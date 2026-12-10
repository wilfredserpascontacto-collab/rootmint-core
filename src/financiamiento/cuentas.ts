/**
 * Las cuentas del modulo de financiamiento.
 *
 * Aca esta TODO lo que se calcula, y nada se guarda: lo pagado, lo vencido, la
 * mora pendiente y el saldo a favor salen de sumar las filas cada vez. Un
 * numero guardado es un numero que algun dia deja de coincidir con las filas
 * que lo explican, y despues nadie sabe cual de los dos tiene razon.
 *
 * La regla que gobierna todo el modulo: el sistema SUMA, no opina. Dice que
 * una cuota vencio y no esta pagada; no decide por su cuenta que el cliente es
 * moroso, porque en este negocio los acuerdos de palabra son la norma y una
 * pantalla que contradice al que cobra deja de usarse.
 */

import type { financings, installments, financingApplications } from "../db/schema-financiamiento.js";

type Credito = typeof financings.$inferSelect;
type Cuota = typeof installments.$inferSelect;
type Aplicacion = typeof financingApplications.$inferSelect;

/**
 * Lo aplicado a una cuota, por concepto. Son dos: la cuota y la mora.
 *
 * El seguro no es un concepto cobrable: va dentro de la cuota (ver la migracion
 * 0019). Las filas viejas de concepto «seguro» se cuentan como cuota, porque es
 * la misma plata cubriendo la misma fila. Si no, una cuota que se cobro completa
 * en los tiempos del seguro aparte apareceria hoy a medio pagar.
 */
export function aplicadoPorCuota(aplicaciones: Aplicacion[]) {
  const porCuota = new Map<string, { cuota: number; mora: number }>();
  for (const a of aplicaciones) {
    if (!a.installmentId) continue;
    const acc = porCuota.get(a.installmentId) ?? { cuota: 0, mora: 0 };
    if (a.concept === "cuota" || a.concept === "seguro") acc.cuota += a.amountCents;
    else if (a.concept === "mora") acc.mora += a.amountCents;
    porCuota.set(a.installmentId, acc);
  }
  return porCuota;
}

/**
 * Una cuota como la ve la pantalla: la fila guardada mas lo que se le aplico.
 *
 * `vencida` mira la fecha y el estado, nunca al cliente: una cuota diferida o
 * condonada no esta vencida aunque su dia haya pasado hace meses.
 */
export function vistaDeCuota(c: Cuota, aplicado: { cuota: number; mora: number }, hoy: string) {
  const esperado = c.expectedCents ?? 0;
  const faltante = Math.max(0, esperado - aplicado.cuota);
  const cuentaComoVencida = c.status !== "diferida" && c.status !== "condonada";
  const seguro = c.insuranceCents ?? 0;
  return {
    id: c.id,
    number: c.number,
    dueDate: c.dueDate,
    expectedCents: c.expectedCents,
    /** De `expectedCents`, cuanto es seguro. Ya esta adentro: no se suma. */
    insuranceCents: c.insuranceCents,
    /** Y cuanto es financiamiento. Es la resta, y se calcula para no guardarla. */
    sinSeguroCents: c.expectedCents === null ? null : Math.max(0, esperado - seguro),
    lateFeeCents: c.lateFeeCents,
    status: c.status,
    note: c.note,
    pagadoCents: aplicado.cuota,
    moraPagadaCents: aplicado.mora,
    faltanteCents: faltante,
    vencida: cuentaComoVencida && !!c.dueDate && c.dueDate <= hoy && faltante > 0,
  };
}

export type VistaCuota = ReturnType<typeof vistaDeCuota>;

/**
 * El resumen de un credito: las seis preguntas que un negocio le hace a su
 * cartera —quien debe, cuanto, cuanto ha pagado, quien esta en mora, quien
 * esta al dia, cuanto falta— contestadas con lo que haya cargado.
 *
 * Cuando falta el precio de venta, `faltaTotalCents` queda en null y la
 * pantalla dice que falta ese dato. Es la unica respuesta honesta: un credito
 * sin precio no tiene total, y poner el saldo de las cuotas cargadas en su
 * lugar seria decirle al cliente un numero que no es.
 */
export function resumenDeCredito(
  credito: Credito,
  cuotas: Cuota[],
  aplicaciones: Aplicacion[],
  hoy: string,
) {
  const porCuota = aplicadoPorCuota(aplicaciones);
  const vistas = cuotas
    .map((c) => vistaDeCuota(c, porCuota.get(c.id) ?? { cuota: 0, mora: 0 }, hoy))
    .sort((a, b) => a.number - b.number);

  const suma = (f: (v: VistaCuota) => number) => vistas.reduce((t, v) => t + f(v), 0);

  const facturadoCents = suma((v) => v.expectedCents ?? 0);
  const pagadoCents = suma((v) => v.pagadoCents);

  // Lo vencido: solo cuotas cuyo dia paso y que siguen contando. Las diferidas
  // por acuerdo quedan fuera a proposito; se informan aparte.
  const vencidoCents = vistas.filter((v) => v.vencida).reduce((t, v) => t + v.faltanteCents, 0);
  const cuotasVencidas = vistas.filter((v) => v.vencida).length;

  const diferidoCents = vistas
    .filter((v) => v.status === "diferida")
    .reduce((t, v) => t + v.faltanteCents, 0);

  const moraGeneradaCents = suma((v) => v.lateFeeCents ?? 0);
  const moraPagadaCents = suma((v) => v.moraPagadaCents);
  const moraPendienteCents = Math.max(0, moraGeneradaCents - moraPagadaCents);

  /**
   * Cuanto del plan es seguro, y cuanto es financiamiento. Solo para saber.
   *
   * No cambia nada de lo que se cobra —la cuota ya lleva el seguro adentro—
   * pero es la pregunta que el cliente hace en el mostrador: «de lo que pago,
   * cuanto es el seguro». Tenerlo a mano evita la respuesta «dejame ver».
   */
  const seguroDelPlanCents = suma((v) => v.insuranceCents ?? 0);
  const sinSeguroDelPlanCents = Math.max(0, facturadoCents - seguroDelPlanCents);

  /**
   * Lo que el cliente entrego de verdad por este credito.
   *
   * No es lo mismo que `pagadoCents`, y confundirlos es una discusion con el
   * cliente enfrente: `pagadoCents` es lo que bajo la deuda, mientras que aca
   * entra tambien la mora y lo que quedo a su favor. Quien pago
   * 10,589 no quiere leer que «lleva pagado 9,569» sin que nadie le explique
   * a donde se fue la diferencia.
   */
  const entregadoCents = aplicaciones.reduce((t, a) => t + a.amountCents, 0);

  const capitalAbonadoCents = aplicaciones
    .filter((a) => a.concept === "capital")
    .reduce((t, a) => t + a.amountCents, 0);

  /**
   * El saldo a favor del cliente. Suma de las aplicaciones de concepto
   * «favor»: positivas cuando se guarda lo que sobro, negativas cuando se usa
   * para cubrir una cuota o una mora. Puede quedar en cero, nunca negativo si
   * quien registra no saca mas de lo que hay.
   */
  const favorCents = aplicaciones
    .filter((a) => a.concept === "favor")
    .reduce((t, a) => t + a.amountCents, 0);

  /** Cuanto falta en total. Null = no se puede saber porque falta el precio. */
  const faltaTotalCents =
    credito.priceCents === null
      ? null
      : Math.max(0, credito.priceCents - (credito.downPaymentCents ?? 0) - pagadoCents - capitalAbonadoCents);

  /**
   * Cuotas que deben plata y no tienen fecha.
   *
   * Una cuota sin fecha no vence nunca —`vencida` exige una fecha cumplida— y
   * por eso un credito con el calendario entero en blanco decia «al dia»
   * aunque no se hubiera pagado un centavo. El numero era correcto y la
   * respuesta era mentira: no hay nada vencido porque no hay nada fechado.
   *
   * Tampoco se le puede avisar al cliente que le toca pagar, que es para lo
   * que existe un calendario. Asi que se cuenta aparte y se dice.
   */
  const cuotasSinFecha = vistas.filter(
    (v) => !v.dueDate && v.status !== "condonada" && v.faltanteCents > 0,
  ).length;

  const estado: "al-dia" | "mora" | "con-acuerdo" | "sin-fechas" =
    cuotasVencidas > 0
      ? "mora"
      : cuotasSinFecha > 0
        ? "sin-fechas"
        : diferidoCents > 0
          ? "con-acuerdo"
          : "al-dia";

  return {
    estado,
    cuotasSinFecha,
    facturadoCents,
    pagadoCents,
    vencidoCents,
    cuotasVencidas,
    diferidoCents,
    moraGeneradaCents,
    moraPagadaCents,
    moraPendienteCents,
    seguroDelPlanCents,
    sinSeguroDelPlanCents,
    entregadoCents,
    capitalAbonadoCents,
    favorCents,
    faltaTotalCents,
    /** Lo que el cliente debe hoy si quiere ponerse al dia: lo vencido mas la mora. */
    debeHoyCents: vencidoCents + moraPendienteCents,
    cuotas: vistas,
  };
}
