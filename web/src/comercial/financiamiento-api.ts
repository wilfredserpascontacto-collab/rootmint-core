/**
 * Lo que la oficina ve del modulo de financiamiento.
 *
 * Los tipos viven aca y no en `api.ts` a proposito: el modulo se enciende o se
 * apaga por cliente, y un archivo aparte se puede leer, revisar y vender como
 * una pieza. Nada de lo que hay aqui se guarda calculado; todo lo que dice
 * «Cents» y no es un campo del contrato lo suma el servidor cada vez.
 */

export type EstadoCredito = "al-dia" | "mora" | "con-acuerdo";
export type EstadoCuota = "pendiente" | "pagada" | "diferida" | "condonada";
export type MetodoPago = "transferencia" | "deposito" | "efectivo" | "cheque" | "otro";
export type Concepto = "cuota" | "mora" | "seguro" | "capital" | "favor";

export const METODO_PAGO: Record<MetodoPago, string> = {
  transferencia: "Transferencia",
  deposito: "Depósito",
  efectivo: "Efectivo",
  cheque: "Cheque",
  otro: "Otro",
};

export const ESTADO_CUOTA: Record<EstadoCuota, string> = {
  pendiente: "Pendiente",
  pagada: "Pagada",
  diferida: "Diferida por acuerdo",
  condonada: "Condonada",
};

export const CONCEPTO: Record<Concepto, string> = {
  cuota: "Cuota",
  mora: "Mora",
  seguro: "Seguro",
  capital: "Abono a capital",
  favor: "A favor del cliente",
};

/** Como se llama cada estado en pantalla, y de que color se pinta. */
export const ESTADO_CREDITO: Record<EstadoCredito, { texto: string; clase: string }> = {
  "al-dia": { texto: "Al día", clase: "si" },
  "con-acuerdo": { texto: "Al día con acuerdo", clase: "pronto" },
  mora: { texto: "En mora", clase: "no" },
};

/** Una fila de la lista. No trae la libreta: serian 500 creditos por 72 cuotas. */
export type CreditoEnLista = {
  id: string;
  label: string;
  description: string | null;
  installmentCents: number | null;
  customer: { id: string; name: string };
  estado: EstadoCredito;
  facturadoCents: number;
  pagadoCents: number;
  vencidoCents: number;
  cuotasVencidas: number;
  diferidoCents: number;
  moraPendienteCents: number;
  favorCents: number;
  /** Nulo cuando falta el precio de venta: no se puede saber, y se dice. */
  faltaTotalCents: number | null;
  debeHoyCents: number;
};

/** Una cuota como la ve la pantalla: la fila guardada mas lo que se le aplico. */
export type Cuota = {
  id: string;
  number: number;
  dueDate: string | null;
  expectedCents: number | null;
  insuranceCents: number | null;
  lateFeeCents: number | null;
  status: EstadoCuota;
  note: string | null;
  pagadoCents: number;
  moraPagadaCents: number;
  seguroPagadoCents: number;
  faltanteCents: number;
  vencida: boolean;
};

/** La ficha: el contrato tal como se guardo, mas todo lo que se calcula. */
export type Credito = {
  id: string;
  customerId: string;
  label: string;
  description: string | null;
  priceCents: number | null;
  downPaymentCents: number | null;
  downPaymentAt: string | null;
  installmentCents: number | null;
  insuranceCents: number | null;
  insuranceInsideInstallment: boolean;
  lateFeeCents: number | null;
  graceDays: number | null;
  dueDayLabel: string | null;
  periodicity: "mensual" | "trimestral";
  annualRateMilli: number | null;
  creditorName: string | null;
  status: "vigente" | "liquidado" | "anulado";
  notes: string | null;
  estado: EstadoCredito;
  facturadoCents: number;
  pagadoCents: number;
  vencidoCents: number;
  cuotasVencidas: number;
  diferidoCents: number;
  moraGeneradaCents: number;
  moraPagadaCents: number;
  moraPendienteCents: number;
  capitalAbonadoCents: number;
  favorCents: number;
  faltaTotalCents: number | null;
  debeHoyCents: number;
  cuotas: Cuota[];
};

export type Aplicacion = { concept: Concepto; amountCents: number; installmentId?: string | null };

export type EstadoDeCuenta = {
  corte: string;
  cliente: { id: string; name: string; phone: string | null } | undefined;
  credito: { label: string; description: string | null; installmentCents: number | null; dueDayLabel: string | null };
  /** Lo que de verdad entregó, seguro y mora incluidos: el número que el cliente reconoce. */
  entregadoCents: number;
  seguroPagadoCents: number;
  llevaPagadoCents: number;
  cuotasPagadas: number;
  leFaltaPagarCents: number | null;
  faltaElPrecio: boolean;
  vencidoCents: number;
  diferidoCents: number;
  moraPendienteCents: number;
  favorCents: number;
  estado: EstadoCredito;
  cuotas: { number: number; dueDate: string | null; expectedCents: number | null; pagadoCents: number; status: EstadoCuota }[];
};

/**
 * Lo que falta de una cuota, concepto por concepto.
 *
 * El seguro cuenta aparte solo cuando el contrato dice que NO va dentro de la
 * cuota. Es la trampa del caso real: $1,366.26 de cuota y $140.00 de seguro se
 * cobran juntos —$1,506.26— pero son dos cosas, y quien las suma como una sola
 * termina con un credito que nunca cuadra.
 */
export function faltaDeCuota(c: Cuota, seguroAparte: boolean) {
  const cuota = Math.max(0, (c.expectedCents ?? 0) - c.pagadoCents);
  const mora = Math.max(0, (c.lateFeeCents ?? 0) - c.moraPagadaCents);
  const seguro = seguroAparte ? Math.max(0, (c.insuranceCents ?? 0) - c.seguroPagadoCents) : 0;
  return { cuota, mora, seguro, total: cuota + mora + seguro };
}

/**
 * Como se lee el estado de una cuota en pantalla.
 *
 * El estado guardado dice lo que alguien DECIDIO —diferida por acuerdo,
 * condonada— y eso manda siempre. Para todo lo demas gana la aritmetica: una
 * cuota cuyo faltante es cero esta pagada, diga lo que diga la columna. Antes
 * una cuota cobrada completa seguia rotulada «Pendiente», y eso en un estado
 * de cuenta que ve el cliente no es un detalle: es una discusion.
 */
export function estadoVisible(
  c: { status: EstadoCuota; expectedCents: number | null; dueDate: string | null },
  faltante: number,
  hoy?: string,
): { texto: string; clase: string } {
  if (c.status === "diferida") return { texto: "Diferida por acuerdo", clase: "pronto" };
  if (c.status === "condonada") return { texto: "Condonada", clase: "" };
  if ((c.expectedCents ?? 0) > 0 && faltante <= 0) return { texto: "Pagada", clase: "si" };
  if (hoy && c.dueDate && c.dueDate <= hoy) return { texto: "Vencida", clase: "no" };
  return { texto: "Pendiente", clase: "" };
}

/**
 * El reparto que propone el sistema cuando entra un pago.
 *
 * Se paga como se cobra de verdad: de la cuota mas vieja a la mas nueva, y
 * dentro de cada una primero la mora, luego el seguro, luego la cuota. Lo que
 * sobra queda a favor del cliente en vez de inventarle un destino.
 *
 * Las cuotas diferidas por acuerdo y las condonadas se saltan: si alguien ya
 * dijo «esa me la esperas», el sistema no va a cobrarla por su cuenta.
 */
export function repartoSugerido(credito: Credito, montoCents: number): Aplicacion[] {
  const seguroAparte = !credito.insuranceInsideInstallment;
  let resto = montoCents;
  const filas: Aplicacion[] = [];
  const cobrables = [...credito.cuotas]
    .filter((c) => c.status !== "diferida" && c.status !== "condonada")
    .sort((a, b) => a.number - b.number);

  for (const c of cobrables) {
    if (resto <= 0) break;
    const falta = faltaDeCuota(c, seguroAparte);
    if (falta.total <= 0) continue;

    // Una cuota que ya vencio, o que ya tiene algo abonado, admite un pago
    // parcial: alguien que debe $1,507 y lleva $500 abonados sigue debiendo, y
    // esos $500 tienen que verse en su cuota.
    //
    // Una cuota FUTURA e intacta, no. O se paga completa o no se toca. Es el
    // caso del camion: entraron $4,561 por tres cuotas y sobraron $40 porque el
    // banco no cobro la comision que el cliente habia previsto. Repartirlos
    // dejaria media cuota de febrero pagada —que nadie pidio— en vez de $40
    // visibles a favor del cliente, que es lo que de verdad son: plata suya.
    const empezada = c.pagadoCents > 0 || c.moraPagadaCents > 0 || c.seguroPagadoCents > 0;
    if (!c.vencida && !empezada && resto < falta.total) break;

    for (const [concepto, monto] of [["mora", falta.mora], ["seguro", falta.seguro], ["cuota", falta.cuota]] as const) {
      if (resto <= 0 || monto <= 0) continue;
      const usar = Math.min(resto, monto);
      filas.push({ concept: concepto, amountCents: usar, installmentId: c.id });
      resto -= usar;
    }
  }
  if (resto > 0) filas.push({ concept: "favor", amountCents: resto, installmentId: null });
  return filas;
}
