/**
 * La cuota, el interes y el saldo de capital.
 *
 * Aca vive la aritmetica del credito: dado el capital, la tasa, el plazo y
 * cada cuanto se paga, cuanto da la cuota y cuanto se debe de verdad si el
 * cliente quiere liquidar hoy.
 *
 * Dos reglas que explican el archivo:
 *
 * 1. Nada se guarda. Igual que en `cuentas.ts`: un numero guardado es un
 *    numero que algun dia deja de coincidir con los datos que lo explican.
 *
 * 2. Cuando falta un dato se devuelve null, no un cero. Un credito sin tasa no
 *    tiene cuota calculada; decir «$0.00» seria contestar una pregunta que
 *    nadie puede contestar todavia.
 *
 * Esto se comprobo contra contratos reales antes de escribirse. Grillo
 * —$23,815 al 10% en 60 cuotas— da $506.00, que es al centavo lo que dice su
 * contrato; Jorge Alfredo —$29,000 al 6% en 36— da $882.24, igual. La hoja de
 * Francisca no dice la tasa, y preguntandole al reves a la formula sale
 * 10.00% exacto.
 */

/** Periodos que caben en un año segun cada cuanto se paga. */
const PERIODOS_POR_ANIO = { mensual: 12, trimestral: 4 } as const;

export type Periodicidad = keyof typeof PERIODOS_POR_ANIO;
/** Sobre saldos: el interes se cobra sobre lo que falta. Plano: una sola vez. */
export type ModoTasa = "saldos" | "plano";

export type DatosDelPlan = {
  /** Capital financiado en centavos: el precio menos la prima. */
  capitalCents: number;
  /** Tasa anual en milesimas, como la guarda la base: 10% = 100. */
  annualRateMilli: number | null;
  /** Cuantas CUOTAS, no cuantos meses. */
  plazo: number | null;
  periodicidad: Periodicidad;
  modo: ModoTasa;
};

/** La tasa de UN periodo, en decimal. 10% anual mensual = 0.008333... */
function tasaDelPeriodo(annualRateMilli: number, periodicidad: Periodicidad): number {
  return annualRateMilli / 1000 / PERIODOS_POR_ANIO[periodicidad];
}

/**
 * La cuota que sale del contrato.
 *
 * Con tasa cero es una division: el precio repartido en partes iguales. Ese no
 * es un caso raro ni un atajo —«compro en efectivo pero lo pago en tres
 * partes» es media cartera— y por eso la misma formula lo cubre sin un camino
 * aparte que mantener.
 *
 * Devuelve null cuando falta un dato. El redondeo es al centavo mas cercano,
 * que es como se escribe en un contrato.
 */
export function cuotaDelPlan(d: DatosDelPlan): number | null {
  const { capitalCents, annualRateMilli, plazo, periodicidad, modo } = d;
  if (!plazo || plazo < 1 || capitalCents <= 0 || annualRateMilli === null) return null;

  if (annualRateMilli === 0) return Math.round(capitalCents / plazo);

  const i = tasaDelPeriodo(annualRateMilli, periodicidad);

  if (modo === "plano") {
    // El interes se calcula una vez sobre el capital completo, por todo el
    // plazo, y se reparte parejo entre las cuotas.
    const interesTotal = capitalCents * i * plazo;
    return Math.round((capitalCents + interesTotal) / plazo);
  }

  // Cuota fija sobre saldos: C = P·i / (1 − (1+i)^−n)
  return Math.round((capitalCents * i) / (1 - Math.pow(1 + i, -plazo)));
}

export type RenglonAmortizacion = {
  numero: number;
  /** Lo que de esa cuota se va en intereses. */
  interesCents: number;
  /** Y lo que de verdad baja la deuda. */
  capitalCents: number;
  /** Lo que queda debiendo despues de pagarla. */
  saldoCents: number;
};

/**
 * La tabla: cuota por cuota, cuanto es interes y cuanto baja el capital.
 *
 * La ultima cuota se cuadra contra el saldo que queda, no contra la formula.
 * Son centavos de redondeo que de otro modo dejarian una deuda de tres o
 * cuatro centavos que nadie puede cobrar ni explicar. En los contratos pasa
 * igual: la hoja de Jorge Alfredo dice «Última Cuota (36): $882.10» contra
 * $882.24 de las otras treinta y cinco.
 */
export function tablaDeAmortizacion(d: DatosDelPlan): RenglonAmortizacion[] {
  const cuota = cuotaDelPlan(d);
  if (cuota === null || !d.plazo) return [];

  const filas: RenglonAmortizacion[] = [];
  let saldo = d.capitalCents;

  if (d.annualRateMilli === 0) {
    for (let n = 1; n <= d.plazo; n++) {
      const capital = n === d.plazo ? saldo : Math.min(cuota, saldo);
      saldo -= capital;
      filas.push({ numero: n, interesCents: 0, capitalCents: capital, saldoCents: saldo });
    }
    return filas;
  }

  const i = tasaDelPeriodo(d.annualRateMilli!, d.periodicidad);

  if (d.modo === "plano") {
    // Con interes plano el reparto es parejo: cada cuota lleva la misma tajada
    // de interes y la misma de capital. No hay saldo decreciente que seguir.
    const interesPorCuota = Math.round((d.capitalCents * i * d.plazo) / d.plazo);
    for (let n = 1; n <= d.plazo; n++) {
      const capital = n === d.plazo ? saldo : Math.max(0, cuota - interesPorCuota);
      saldo -= capital;
      filas.push({
        numero: n,
        interesCents: n === d.plazo ? Math.max(0, cuota - capital) : interesPorCuota,
        capitalCents: capital,
        saldoCents: Math.max(0, saldo),
      });
    }
    return filas;
  }

  for (let n = 1; n <= d.plazo; n++) {
    const interes = Math.round(saldo * i);
    const capital = n === d.plazo ? saldo : Math.max(0, cuota - interes);
    saldo -= capital;
    filas.push({
      numero: n,
      interesCents: interes,
      capitalCents: capital,
      saldoCents: Math.max(0, saldo),
    });
  }
  return filas;
}

/**
 * Cuanto debe de capital despues de pagar `cuotasPagadas` cuotas.
 *
 * Este es el numero de «quiero pagar todo hoy», y NO es lo mismo que sumar
 * las cuotas que faltan: esas traen adentro los intereses de los meses que el
 * cliente ya no va a usar. Cobrarselos seria cobrarle por un prestamo que
 * devolvio antes.
 *
 * Lo que la empresa decida hacer con eso —perdonar el interes futuro, cobrar
 * una penalizacion por pago anticipado— es una politica del negocio y se
 * decide arriba, no aqui. Aca solo esta el saldo.
 *
 * ML Motors lo confirmo el 11 de diciembre de 2026: liquidar es pagar el
 * capital pendiente y nada mas. Sin penalizacion por pago anticipado y sin
 * los intereses del plazo que el cliente ya no va a usar. Esto NO es un
 * descuido ni un calculo a medias: es la politica, preguntada y contestada.
 * Quien venga a «arreglarlo» sumandole las cuotas que faltan, que pregunte
 * primero.
 */
export function saldoDeCapital(d: DatosDelPlan, cuotasPagadas: number): number | null {
  const tabla = tablaDeAmortizacion(d);
  if (!tabla.length) return null;
  if (cuotasPagadas <= 0) return d.capitalCents;
  const fila = tabla[Math.min(cuotasPagadas, tabla.length) - 1];
  return fila ? fila.saldoCents : null;
}

/** Lo que el cliente termina pagando en total, y cuanto de eso es interes. */
export function totalesDelPlan(d: DatosDelPlan): { totalCents: number; interesCents: number } | null {
  const tabla = tablaDeAmortizacion(d);
  if (!tabla.length) return null;
  const interes = tabla.reduce((t, f) => t + f.interesCents, 0);
  const capital = tabla.reduce((t, f) => t + f.capitalCents, 0);
  return { totalCents: capital + interes, interesCents: interes };
}
