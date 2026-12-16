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
import { cuotaDelPlan, saldoDeCapital, tablaDeAmortizacion, type DatosDelPlan } from "./amortizacion.js";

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

  /**
   * De lo que el cliente lleva pagado, cuanto se fue en seguro.
   *
   * Importa porque el seguro NO abona la deuda: ese dinero se va a la
   * aseguradora. Restarlo del capital como si fuera abono es regalarle plata
   * al cliente en los libros.
   *
   * Con Hector el error se veia exacto: 6 cuotas de $746.91 restadas enteras
   * daban un saldo de $17,518.54 cuando su propia hoja decia $18,358.54. La
   * diferencia eran $840.00, que son seis meses de seguro a $140. En 36 cuotas
   * habrian sido $5,040 de deuda desaparecida.
   *
   * Se prorratea: si de una cuota de $746.91 lleva pagada la mitad, se cuenta
   * la mitad de sus $140 de seguro.
   */
  const seguroPagadoCents = vistas.reduce((t, v) => {
    const esperado = v.expectedCents ?? 0;
    const seguro = v.insuranceCents ?? 0;
    if (esperado <= 0 || seguro <= 0 || v.pagadoCents <= 0) return t;
    const proporcion = Math.min(1, v.pagadoCents / esperado);
    return t + Math.round(seguro * proporcion);
  }, 0);

  /** Lo pagado que de verdad bajo la deuda: sin la parte del seguro. */
  const abonadoAlCapitalCents = Math.max(0, pagadoCents - seguroPagadoCents);

  /**
   * Lo que al cliente todavia le falta entregar por este credito.
   *
   * Es la suma de lo que falta en cada cuota del calendario, mas la mora que
   * debe, menos lo que tiene a su favor y lo que abono directo a capital.
   *
   * NO es el capital pendiente. Aca adentro van los intereses de todos los
   * meses que faltan, y por eso este numero SIEMPRE es mayor que
   * `saldoCapitalCents`: liquidar hoy sale mas barato que seguir pagando.
   *
   * Antes esto se calculaba restandole los pagos al capital, como si cada
   * centavo pagado fuera abono. No lo es: de la primera cuota de Grillo, de
   * $506.00, solo $307.54 bajaron el capital; los otros $198.46 fueron
   * intereses del mes. Con aquel error, el FAW de Jose Adilio con 4 cuotas
   * pagadas decia «le falta $21,883.48» y «si liquida hoy $22,505.53»:
   * liquidar salia mas caro que seguir debiendo cinco años, que es
   * imposible. Un cliente que viera las dos cifras juntas tendria razon en
   * desconfiar de las dos.
   *
   * Null cuando el calendario no cubre el contrato entero: sin plazo, o con
   * menos cuotas armadas que el plazo, lo que se puede sumar no es lo que
   * falta. Esto salio importando la cartera vieja: catorce creditos no traen
   * plazo en el expediente, y con solo las cuotas ya pagadas en el
   * calendario, sumar daba $0.00 y la pantalla decia «al dia, no debe nada»
   * de gente que debe miles. Un numero que no se sabe se dice «—», no cero.
   */
  const cuotasConMonto = vistas.filter((v) => v.expectedCents !== null);
  const calendarioIncompleto =
    credito.termCount === null || cuotasConMonto.length < credito.termCount;
  const faltaTotalCents =
    cuotasConMonto.length === 0 || calendarioIncompleto
      ? null
      : Math.max(
          0,
          cuotasConMonto.reduce((t, v) => t + v.faltanteCents, 0) +
            moraPendienteCents -
            favorCents -
            capitalAbonadoCents,
        );

  /** Cuotas enteramente cubiertas. Es lo que el cliente cuenta: «llevo diez». */
  const cuotasPagadas = vistas.filter((v) => (v.expectedCents ?? 0) > 0 && v.faltanteCents === 0).length;

  /**
   * El plan del contrato: capital, plazo, tasa y como se cobra el interes.
   *
   * Con los cuatro datos el sistema puede contestar las dos preguntas que de
   * verdad hace el negocio: cuanto tendria que ser la cuota —util para
   * comprobar la que esta escrita— y cuanto debe el cliente si quiere
   * liquidar hoy. Si falta alguno, los dos quedan en null y se dice.
   */
  const capitalFinanciadoCents =
    credito.priceCents === null ? null : Math.max(0, credito.priceCents - (credito.downPaymentCents ?? 0));

  const plan: DatosDelPlan | null =
    capitalFinanciadoCents === null
      ? null
      : {
          capitalCents: capitalFinanciadoCents,
          annualRateMilli: credito.annualRateMilli,
          plazo: credito.termCount,
          periodicidad: credito.periodicity,
          modo: credito.rateMode,
        };

  /** La cuota que sale del contrato. Sirve para contrastar la que se tecleó. */
  const cuotaCalculadaCents = plan ? cuotaDelPlan(plan) : null;

  /**
   * El reparto de cada cuota: cuanto se va en intereses y cuanto baja la deuda.
   *
   * Es el del CONTRATO, no el del dia en que de verdad pagaron. El sistema no
   * devenga interes por dia de atraso: cobra la mora fija. Una cuota pagada
   * tarde aparece aqui con el mismo interes pactado, y la pantalla tiene que
   * decirlo para que nadie crea que se le cobro de mas.
   */
  const amortizacion = plan ? tablaDeAmortizacion(plan) : [];

  /**
   * Cuanto debe de capital si quiere pagar todo hoy.
   *
   * No es sumar las cuotas que faltan: esas traen adentro los intereses de los
   * meses que el cliente ya no va a usar.
   */
  const saldoCapitalCents = plan ? saldoDeCapital(plan, cuotasPagadas) : null;

  /** Cuotas del contrato que todavia no se pagan. Null si no se sabe el plazo. */
  const cuotasQueFaltan = credito.termCount === null ? null : Math.max(0, credito.termCount - cuotasPagadas);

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
    cuotasPagadas,
    cuotasQueFaltan,
    plazoDelContrato: credito.termCount,
    capitalFinanciadoCents,
    cuotaCalculadaCents,
    saldoCapitalCents,
    seguroPagadoCents,
    abonadoAlCapitalCents,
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
    amortizacion,
    /** Lo que el cliente debe hoy si quiere ponerse al dia: lo vencido mas la mora. */
    debeHoyCents: vencidoCents + moraPendienteCents,
    cuotas: vistas,
  };
}
