/**
 * Lo que la oficina ve del modulo de financiamiento.
 *
 * Los tipos viven aca y no en `api.ts` a proposito: el modulo se enciende o se
 * apaga por cliente, y un archivo aparte se puede leer, revisar y vender como
 * una pieza. Nada de lo que hay aqui se guarda calculado; todo lo que dice
 * «Cents» y no es un campo del contrato lo suma el servidor cada vez.
 */

export type EstadoCredito = "al-dia" | "mora" | "con-acuerdo" | "sin-fechas";
export type EstadoCuota = "pendiente" | "pagada" | "diferida" | "condonada";
export type MetodoPago = "transferencia" | "deposito" | "efectivo" | "cheque" | "otro";
/**
 * A dónde puede ir la plata de un pago.
 *
 * «seguro» sigue en la lista solo para poder LEER recibos viejos: desde la
 * migración 0019 el seguro va dentro de la cuota y el sistema ya no manda
 * plata ahí. Lo que se puede elegir hoy está en `CONCEPTOS_QUE_SE_ELIGEN`.
 */
export type Concepto = "cuota" | "mora" | "seguro" | "capital" | "favor";

export const CONCEPTOS_QUE_SE_ELIGEN = ["cuota", "mora", "capital", "favor"] as const;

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
  /** Solo aparece en recibos de antes de la migración 0019. */
  seguro: "Seguro (recibo viejo)",
  capital: "Abono a capital",
  favor: "A favor del cliente",
};

/** Como se llama cada estado en pantalla, y de que color se pinta. */
export const ESTADO_CREDITO: Record<EstadoCredito, { texto: string; clase: string }> = {
  "al-dia": { texto: "Al día", clase: "si" },
  "con-acuerdo": { texto: "Al día con acuerdo", clase: "pronto" },
  mora: { texto: "En mora", clase: "no" },
  /**
   * No es un estado de cobranza: es el sistema admitiendo que no sabe.
   *
   * Con las cuotas sin fecha no hay nada vencido, y antes eso se mostraba como
   * «Al día» —que suena a que el cliente está bien cuando en realidad nadie
   * puede saberlo—. Se dice lo que pasa y se pide el dato que falta.
   */
  "sin-fechas": { texto: "Falta ponerle fechas", clase: "pronto" },
};

/** Una fila de la lista. No trae la libreta: serian 500 creditos por 72 cuotas. */
export type CreditoEnLista = {
  id: string;
  label: string;
  description: string | null;
  installmentCents: number | null;
  customer: { id: string; name: string };
  estado: EstadoCredito;
  /** Cuotas que deben plata y no tienen fecha: no vencen nunca y no se pueden avisar. */
  cuotasSinFecha: number;
  cuotasPagadas: number;
  /** Del plazo del contrato, cuántas faltan. Null si no se sabe el plazo. */
  cuotasQueFaltan: number | null;
  /** Lo que debe si quiere liquidar hoy. Null si falta precio, plazo o tasa. */
  saldoCapitalCents: number | null;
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
  /** La cuota completa, con el seguro ya adentro. Es lo unico que se exige. */
  expectedCents: number | null;
  /** De esa cuota, cuanto es seguro. Solo para saber: no se suma. */
  insuranceCents: number | null;
  /** Y cuanto es financiamiento. Lo calcula el servidor; no se guarda. */
  sinSeguroCents: number | null;
  lateFeeCents: number | null;
  status: EstadoCuota;
  note: string | null;
  pagadoCents: number;
  moraPagadaCents: number;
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
  /** De la cuota pactada, cuanto es seguro. Desglose informativo, no un cargo. */
  insuranceCents: number | null;
  lateFeeCents: number | null;
  graceDays: number | null;
  dueDayLabel: string | null;
  periodicity: "mensual" | "trimestral";
  annualRateMilli: number | null;
  /** Cuántas CUOTAS son, no cuántos meses. Null = no se sabe. */
  termCount: number | null;
  /** Si el interés se cobra sobre saldos o plano. */
  rateMode: "saldos" | "plano";
  creditorName: string | null;
  status: "vigente" | "liquidado" | "anulado";
  notes: string | null;
  estado: EstadoCredito;
  /** Cuotas que deben plata y no tienen fecha: no vencen nunca y no se pueden avisar. */
  cuotasSinFecha: number;
  cuotasPagadas: number;
  /** Del plazo del contrato, cuántas faltan. Null si no se sabe el plazo. */
  cuotasQueFaltan: number | null;
  /** Lo que debe si quiere liquidar hoy. Null si falta precio, plazo o tasa. */
  saldoCapitalCents: number | null;
  facturadoCents: number;
  pagadoCents: number;
  vencidoCents: number;
  cuotasVencidas: number;
  diferidoCents: number;
  moraGeneradaCents: number;
  moraPagadaCents: number;
  moraPendienteCents: number;
  /** De todo el plan, cuanto es seguro y cuanto financiamiento. Informativo. */
  seguroDelPlanCents: number;
  sinSeguroDelPlanCents: number;
  capitalAbonadoCents: number;
  plazoDelContrato: number | null;
  capitalFinanciadoCents: number | null;
  /** La cuota que sale del contrato. Sirve para contrastar la escrita. */
  cuotaCalculadaCents: number | null;
  /** De lo pagado, cuánto se fue en seguro. No abona la deuda. */
  seguroPagadoCents: number;
  abonadoAlCapitalCents: number;
  favorCents: number;
  faltaTotalCents: number | null;
  debeHoyCents: number;
  /**
   * Cómo se reparte cada cuota del contrato entre intereses y capital.
   *
   * Es el reparto PACTADO, no el del día en que pagaron: el sistema no
   * devenga interés por día de atraso, cobra la mora fija. Viene vacía si
   * falta el precio, el plazo o la tasa.
   */
  amortizacion: RenglonAmortizacion[];
  cuotas: Cuota[];
};

export type RenglonAmortizacion = {
  numero: number;
  /** Lo que de esa cuota se va en intereses. */
  interesCents: number;
  /** Y lo que de verdad baja la deuda. */
  capitalCents: number;
  /** Lo que queda debiendo después de pagarla. */
  saldoCents: number;
};

export type Aplicacion = { concept: Concepto; amountCents: number; installmentId?: string | null };

export type EstadoDeCuenta = {
  corte: string;
  cliente: { id: string; name: string; phone: string | null } | undefined;
  credito: {
    label: string;
    description: string | null;
    installmentCents: number | null;
    insuranceCents: number | null;
    /** El día del mes que manda el contrato, leído del calendario. */
    diaDePago: number | null;
    periodicity: "mensual" | "trimestral";
  };
  /** Lo que de verdad entregó, mora incluida: el número que el cliente reconoce. */
  entregadoCents: number;
  /** El desglose del plan entero. */
  seguroDelPlanCents: number;
  sinSeguroDelPlanCents: number;
  llevaPagadoCents: number;
  /** Y el desglose de lo que ya pagó: esto sí sale impreso. */
  seguroPagadoCents: number;
  abonadoAlCapitalCents: number;
  cuotasPagadas: number;
  leFaltaPagarCents: number | null;
  sinCalendario: boolean;
  vencidoCents: number;
  diferidoCents: number;
  moraPendienteCents: number;
  favorCents: number;
  estado: EstadoCredito;
  /** Cuotas que deben plata y no tienen fecha: no vencen nunca y no se pueden avisar. */
  cuotasSinFecha: number;
  cuotas: { number: number; dueDate: string | null; expectedCents: number | null; pagadoCents: number; status: EstadoCuota }[];
};

/**
 * Lo que falta de una cuota. Son dos cosas, no tres: la cuota y la mora.
 *
 * El seguro no entra. La cuota se registra como va en el contrato, con el
 * seguro ya adentro: la del caso real son $1,506.26, no «$1,366.26 mas $140».
 * Cobrarlo aparte era una segunda forma de cobrar lo mismo, y dos formas son
 * una que algun dia alguien elige mal.
 */
export function faltaDeCuota(c: Cuota) {
  const cuota = Math.max(0, (c.expectedCents ?? 0) - c.pagadoCents);
  const mora = Math.max(0, (c.lateFeeCents ?? 0) - c.moraPagadaCents);
  return { cuota, mora, total: cuota + mora };
}

/**
 * De una cuota, cuanto es seguro y cuanto financiamiento. SOLO PARA SABER.
 *
 * No cambia lo que se cobra —el total es `expectedCents` y nada mas— pero es
 * la pregunta que cae en el mostrador: «de lo que pago, cuanto es el seguro».
 * Devuelve null cuando la cuota no trae desglose cargado, y entonces la
 * pantalla no inventa una resta: no muestra nada.
 */
export function desgloseDeCuota(c: { expectedCents: number | null; insuranceCents: number | null }) {
  if (c.expectedCents === null || c.insuranceCents === null || c.insuranceCents <= 0) return null;
  return { seguro: c.insuranceCents, sinSeguro: Math.max(0, c.expectedCents - c.insuranceCents) };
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
 * dentro de cada una primero la mora y luego la cuota. Lo que sobra queda a
 * favor del cliente en vez de inventarle un destino.
 *
 * Las cuotas diferidas por acuerdo y las condonadas se saltan: si alguien ya
 * dijo «esa me la esperas», el sistema no va a cobrarla por su cuenta.
 */
/**
 * Debajo de un dólar, un sobrante no es un abono: es una migaja.
 * Se queda a favor del cliente en vez de ensuciar la cuota siguiente.
 */
const MIGAJA = 100;

export function repartoSugerido(
  credito: Credito,
  montoCents: number,
  /**
   * De lo que entregó, cuánto es mora que NO estaba anotada en la cuota.
   *
   * Pasa todo el tiempo en el mostrador: el cliente llega tarde, paga la cuota
   * y los $50 del recargo en un solo billete, y quien cobra no va a entrar
   * antes a la cuota a escribirle la mora. Se declara aquí y el sistema la
   * separa de la cuota, que es lo que importa: la mora no abona la deuda.
   */
  moraDeclaradaCents = 0,
): Aplicacion[] {
  let resto = montoCents;
  const filas: Aplicacion[] = [];
  const cobrables = [...credito.cuotas]
    .filter((c) => c.status !== "diferida" && c.status !== "condonada")
    .sort((a, b) => a.number - b.number);

  /**
   * La mora declarada se cobra primero, contra la cuota más vieja que todavía
   * deba algo: el recargo es por llegar tarde a ESA, no al crédito entero.
   *
   * Se anota aquí cuánta mora quedó ya asignada a esa cuota, porque más abajo
   * el reparto vuelve a mirarla. Sin esto, una cuota que ya traía los $50
   * anotados y a la que además se le declaran $50 se llevaría $100: la mora
   * contada dos veces, y un cliente discutiendo un recargo que no existe.
   */
  const moraYaPuesta = new Map<string, number>();
  if (moraDeclaradaCents > 0) {
    const destino = cobrables.find((c) => faltaDeCuota(c).total > 0) ?? cobrables[0];
    const usar = Math.min(resto, moraDeclaradaCents);
    if (destino && usar > 0) {
      filas.push({ concept: "mora", amountCents: usar, installmentId: destino.id });
      moraYaPuesta.set(destino.id, usar);
      resto -= usar;
    }
  }

  for (const c of cobrables) {
    if (resto <= 0) break;
    const bruto = faltaDeCuota(c);
    const yaPuesta = moraYaPuesta.get(c.id) ?? 0;
    const falta = {
      mora: Math.max(0, bruto.mora - yaPuesta),
      cuota: bruto.cuota,
      total: Math.max(0, bruto.total - yaPuesta),
    };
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
    const empezada = c.pagadoCents > 0 || c.moraPagadaCents > 0;
    if (!c.vencida && !empezada && resto < falta.total) break;

    /**
     * Una migaja no abre una cuota.
     *
     * Pasa al usar un saldo a favor: se cubre la cuota vieja al centavo y
     * sobran 58 centavos, que caen sobre la siguiente y la dejan «empezada».
     * Eso no es un abono, es ruido: una fila en el estado de cuenta diciendo
     * que el cliente abonó medio dólar, y una cuota que a partir de ahí
     * admite parciales porque ya figura tocada.
     *
     * La regla de arriba ya protege a las cuotas futuras. Esta protege a las
     * vencidas que todavía nadie tocó. Un parcial de verdad —$500 contra una
     * cuota de $1,507— pasa sin problema; lo que se detiene es el resto que
     * no alcanza ni para un dólar. Se queda a favor, que es lo que es.
     */
    if (!empezada && resto < MIGAJA && resto < falta.total) break;

    for (const [concepto, monto] of [["mora", falta.mora], ["cuota", falta.cuota]] as const) {
      if (resto <= 0 || monto <= 0) continue;
      const usar = Math.min(resto, monto);
      filas.push({ concept: concepto, amountCents: usar, installmentId: c.id });
      resto -= usar;
    }
  }
  if (resto > 0) filas.push({ concept: "favor", amountCents: resto, installmentId: null });
  return filas;
}

/**
 * El día de pago y el vencimiento final, leídos del calendario.
 *
 * Los dos salen de las cuotas, no de un campo que alguien teclea. Un dato que
 * se escribe dos veces termina diciendo dos cosas distintas, y la que gana es
 * siempre la equivocada.
 *
 * El día se toma del MAYOR día del mes entre las cuotas fechadas, no de la
 * primera. Un crédito que se paga el 30 tiene su cuota de febrero el 28,
 * porque el mes no llega; leer esa fila diría «paga 28», que no es lo que
 * dice el contrato. El recorte de fin de mes solo puede bajar el día, nunca
 * subirlo, así que el mayor es siempre el verdadero.
 */
export function planDePago(credito: Credito): { diaTexto: string; ultima: string | null } | null {
  const fechadas = credito.cuotas.map((c) => c.dueDate).filter((f): f is string => !!f);
  if (!fechadas.length) return null;
  const ancla = Math.max(...fechadas.map((f) => Number(f.slice(8, 10))));
  const ultima = fechadas.reduce((a, b) => (b > a ? b : a));
  const diaTexto =
    credito.periodicity === "trimestral" ? `el ${ancla}, cada tres meses` : `${ancla} de cada mes`;
  return { diaTexto, ultima };
}

/**
 * Un pago anotado, con el reparto que se le dio.
 *
 * Se llama pago y no recibo a propósito: esto es una libreta, no un emisor de
 * comprobantes. Lo que se guarda es «entró esta plata este día», y si el monto
 * salió mal se corrige.
 */
export type Pago = {
  id: string;
  paidOn: string;
  amountCents: number;
  method: MetodoPago | null;
  reference: string | null;
  notes: string | null;
  aplicaciones: Aplicacion[];
};
