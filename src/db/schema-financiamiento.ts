/**
 * Modulo de financiamiento: vender a plazos y cobrar cuota por cuota.
 *
 * El nucleo ya sabe cobrar una cuenta —factura, abonos, saldo— y eso le sirve
 * a una ferreteria que vende a 30 dias. Lo que no sabe es llevar un
 * CALENDARIO: «me va a dar $470.40 cada 27 durante 36 meses, mas el seguro, y
 * si se atrasa son $50». Eso es lo que agrega este modulo.
 *
 * Cuelga de `customers` sin tocar el nucleo, como bloques y servicio.
 *
 * Las mismas convenciones:
 * - Todo monto es un entero de CENTAVOS.
 * - Nada se borra de verdad: deletedAt.
 * - Lo que se puede calcular, no se guarda.
 *
 * Y una propia, que es la razon de ser del modulo:
 * - NADA es obligatorio salvo el cliente y un nombre. Un negocio empieza a
 *   usar esto con lo que tiene hoy —un nombre y una cuota— y completa el
 *   expediente cuando consigue el contrato. Un sistema que exige el precio
 *   antes de dejar anotar un pago no se usa: se vuelve al cuaderno.
 *   La consecuencia es que el sistema a veces NO PUEDE contestar «cuanto le
 *   falta en total», y entonces lo dice, en vez de inventar un numero.
 */

import { pgTable, pgEnum, uuid, text, integer, date, timestamp, index } from "drizzle-orm/pg-core";
import { users, customers } from "./schema.js";

/** Cada cuanto toca pagar. Hay clientes con cuota trimestral: asumir mensual los deja fuera. */
export const financingPeriodicityEnum = pgEnum("financing_periodicity", ["mensual", "trimestral"]);

/** Sobre saldos (cuota fija de siempre) o plano (el interes repartido parejo). */
export const financingRateModeEnum = pgEnum("financing_rate_mode", ["saldos", "plano"]);

/** En que anda el credito. «Anulado» no borra: deja de contar y se puede explicar. */
export const financingStatusEnum = pgEnum("financing_status", ["vigente", "liquidado", "anulado"]);

/**
 * Un credito: lo que se le vendio a un cliente a plazos.
 *
 * Un cliente puede tener varios (dos camiones comprados en fechas distintas,
 * una retroexcavadora y un minicargador). Cada uno lleva su cuota, su seguro y
 * su mora, porque en la practica no coinciden.
 */
export const financings = pgTable(
  "financings",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id),

    /** Como se le dice: «2 camiones», «la retro». Es lo unico obligatorio ademas del cliente. */
    label: text("label").notNull(),

    /** Que se vendio, con las palabras de quien lo vendio. Marca, placa, VIN si se tienen. */
    description: text("description"),

    // --- El dinero. Todo puede faltar. ---

    /** Precio de venta. Sin esto el sistema NO puede decir cuanto falta en total, y lo dice. */
    priceCents: integer("price_cents"),

    /** La prima. Se da una vez y no es una cuota: por eso vive aca y no en la libreta. */
    downPaymentCents: integer("down_payment_cents"),
    /** Cuando entro la prima. Un DIA, no un instante (ver installments.dueDate). */
    downPaymentAt: date("down_payment_at", { mode: "string" }),

    /** La cuota pactada. Precarga cada fila de la libreta, pero cada fila puede llevar otra. */
    installmentCents: integer("installment_cents"),

    /**
     * Cuanto de la cuota es seguro. SOLO PARA SABER: no se cobra aparte.
     *
     * La cuota se registra como va en el contrato, con el seguro ya adentro, y
     * `installmentCents` es ese numero completo. Esto de aca solo contesta la
     * pregunta «de esos $746.91, cuanto es seguro»: $140.00, y los otros
     * $606.91 son financiamiento. Vacio = no se desglosa, o no lleva seguro.
     *
     * Antes habia una bandera `insuranceInsideInstallment` para elegir entre
     * cobrarlo adentro o aparte. Se quito a proposito (ver migracion 0019): dos
     * formas de cobrar lo mismo es una que algun dia alguien elige mal, y el
     * cliente no quiere explicaciones de seguros — quiere saber cuanto debe.
     */
    insuranceCents: integer("insurance_cents"),

    /**
     * Lo que se cobra por una cuota pagada tarde. En este negocio es un monto
     * FIJO por cuota ($50, $100), no un porcentaje por dia.
     */
    lateFeeCents: integer("late_fee_cents"),

    /** Dias de gracia antes de que corra la mora. Vacio = no se pacto ninguno. */
    graceDays: integer("grace_days"),

    /**
     * Cuando toca pagar, tal como esta escrito en el contrato: «27 de cada
     * mes», «cada 30». Texto y no un numero porque asi lo dicen el cliente y
     * el papel, y porque «30 de cada mes» en febrero no es el 30.
     * Las fechas que de verdad valen son las de cada cuota.
     */
    dueDayLabel: text("due_day_label"),

    periodicity: financingPeriodicityEnum("periodicity").notNull().default("mensual"),

    /**
     * Tasa anual en MILESIMAS (8% anual = 80), como el IVA del nucleo.
     * Vacio = se desconoce. Cero es un valor legitimo y frecuente: hay
     * creditos donde «las cuotas son solo capital».
     *
     * Junto con `termCount` y `rateMode` es lo que permite calcular la cuota y
     * el saldo de capital. Durante un tiempo este campo se guardo y no se uso
     * para nada: estaba el dato y el sistema seguia sin poder decir cuanto
     * debia un cliente que queria liquidar.
     */
    annualRateMilli: integer("annual_rate_milli"),

    /**
     * Cuantas CUOTAS son, no cuantos meses.
     *
     * En un credito trimestral de un año son 4, no 12. Se cuenta en cuotas
     * porque asi esta escrito el contrato y asi lo dice el cliente: «me faltan
     * doce».
     *
     * Vacio = no se sabe. Sin este dato el sistema deducia el plazo de cuantas
     * filas tenia el calendario, y entonces un credito de 36 cuotas al que
     * alguien le genero 108 era, para el sistema, un credito de 108.
     */
    termCount: integer("term_count"),

    /**
     * Como se calculo la cuota. Hay contratos de las dos clases.
     *
     * - «saldos»: el interes se cobra cada periodo sobre lo que todavia se
     *   debe. Es la cuota fija de siempre.
     * - «plano»: el interes se calcula una vez sobre el capital completo y se
     *   reparte entre todas las cuotas.
     *
     * El mismo 8% sobre $22,000 a 48 cuotas da $537.08 de un modo y $605.00
     * del otro. No es un detalle: son $3,351 en el plazo completo, y es la
     * diferencia entre un saldo de liquidacion correcto y uno inventado.
     */
    rateMode: financingRateModeEnum("rate_mode").notNull().default("saldos"),

    /**
     * A nombre de quien quedo el credito.
     *
     * No siempre es la empresa: hay contratos a nombre de una persona. Si eso
     * fuera un supuesto en vez de un campo, el dia que haya que reclamar
     * nadie sabria a quien le toca.
     */
    creditorName: text("creditor_name"),

    status: financingStatusEnum("status").notNull().default("vigente"),
    notes: text("notes"),

    createdBy: uuid("created_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => ({ porCliente: index("financings_customer_idx").on(t.customerId) }),
);

/**
 * En que anda una cuota.
 *
 * «diferida» existe por un caso real y es la razon por la que el sistema
 * anterior no se pudo usar: a una clienta se le corrieron tres cuotas al final
 * por acuerdo. Sin este estado, el sistema la marcaba atrasada en tres cuotas
 * y la contradecia delante de ella. Una cuota diferida NO cuenta como vencida
 * y su mora queda congelada en la que ya se genero.
 *
 * «condonada» es la otra mitad: se decidio no cobrarla. Tambien hay que poder
 * decirlo, o alguien la va a dejar «pendiente» para siempre.
 */
export const installmentStatusEnum = pgEnum("installment_status", [
  "pendiente",
  "pagada",
  "diferida",
  "condonada",
]);

/**
 * Una fila de la libreta: la cuota que tocaba tal dia.
 *
 * Lo que se PAGO no esta aca. Se calcula sumando lo que se le aplico desde los
 * recibos, porque una cuota se puede cubrir con tres depositos en tres fechas
 * distintas y un solo campo «pagado» no sabria contar eso.
 */
export const installments = pgTable(
  "installments",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    financingId: uuid("financing_id")
      .notNull()
      .references(() => financings.id),

    /** El numero que se dice en voz alta: «la cuota 11». */
    number: integer("number").notNull(),

    /**
     * El dia que tocaba. Es un DIA y no un instante: con zona horaria, una
     * cuota del 27 anotada de noche en El Salvador cae el 28 y nace en mora.
     */
    dueDate: date("due_date", { mode: "string" }),

    /**
     * Lo que se cobra por esta cuota, COMPLETO y con el seguro ya adentro.
     * Precargado del credito, editable fila por fila. Es el unico numero que
     * se le exige al cliente por esta fila.
     */
    expectedCents: integer("expected_cents"),

    /** Cuanto de `expectedCents` es seguro. Solo para saber: no se suma, ya esta adentro. */
    insuranceCents: integer("insurance_cents"),

    /**
     * La mora que esta cuota genero. Se ESCRIBE, no se deduce.
     *
     * El sistema no decide solo cuando alguien esta en mora: avisa que la
     * fecha paso y que no hay pago, y quien cobra decide si la carga. Si la
     * calculara solo, cada acuerdo de palabra —que en este negocio son
     * todos— se volveria una pelea con la pantalla.
     */
    lateFeeCents: integer("late_fee_cents"),

    status: installmentStatusEnum("status").notNull().default("pendiente"),

    /** Lo que haya que explicar de esta fila. Es interna: no sale en el estado de cuenta. */
    note: text("note"),

    createdBy: uuid("created_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => ({
    porCredito: index("installments_financing_idx").on(t.financingId),
    porVencimiento: index("installments_due_idx").on(t.dueDate),
  }),
);

export const paymentMethodEnum = pgEnum("financing_payment_method", [
  "transferencia",
  "deposito",
  "efectivo",
  "cheque",
  "otro",
]);

/**
 * Un deposito: la plata tal como entro.
 *
 * Existe porque el dinero casi nunca cae ordenado. Un cliente deposita $1,002
 * que cubren dos camiones; otro paga una cuota en tres partes a lo largo de un
 * mes; otro manda de mas y queda a favor. Si lo unico que se pudiera anotar
 * fuera «cuota pagada», todo eso habria que repartirlo a mano y el sobrante se
 * perderia de vista.
 *
 * El recibo guarda lo que entro. El reparto va aparte.
 */
export const financingReceipts = pgTable(
  "financing_receipts",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    /**
     * Cuelga del CLIENTE y no del credito, porque un solo deposito puede
     * cubrir varios creditos del mismo cliente.
     */
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id),

    /** El dia que pago, no el dia que se anoto. A veces se anota una semana despues. */
    paidOn: date("paid_on", { mode: "string" }).notNull(),

    /** Lo que entrego de verdad, antes de repartirlo. */
    amountCents: integer("amount_cents").notNull(),

    method: paymentMethodEnum("method"),
    /** N.o de operacion, boleta, lo que permita encontrarlo en el banco. */
    reference: text("reference"),
    notes: text("notes"),

    /** Un recibo equivocado no se borra: se anula con su motivo y deja de contar. */
    annulledAt: timestamp("annulled_at", { withTimezone: true }),
    annulledBy: uuid("annulled_by").references(() => users.id),
    annulReason: text("annul_reason"),

    createdBy: uuid("created_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => ({
    porCliente: index("financing_receipts_customer_idx").on(t.customerId),
    porFecha: index("financing_receipts_paid_idx").on(t.paidOn),
  }),
);

/**
 * A que se aplico cada parte de un deposito.
 *
 * «capital» acorta el credito pero NO adelanta cuotas: es la confusion mas
 * cara de este negocio —el cliente abona $2,000 creyendo que ya no paga tres
 * meses— y por eso es un concepto aparte y no «pago de la cuota».
 *
 * «favor» es lo que sobro y quedo guardado del cliente. No se pierde y no es
 * de la empresa: se puede usar despues para una cuota o para una mora, y si el
 * credito se liquida, se devuelve.
 */
export const paymentConceptEnum = pgEnum("financing_payment_concept", [
  "cuota",
  "mora",
  "seguro",
  "capital",
  "favor",
]);

export const financingApplications = pgTable(
  "financing_applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    receiptId: uuid("receipt_id")
      .notNull()
      .references(() => financingReceipts.id),

    /** A que credito. Vacio solo cuando el concepto es «favor» sin asignar. */
    financingId: uuid("financing_id").references(() => financings.id),

    /** A que cuota, cuando el concepto es «cuota» o la mora de una cuota en particular. */
    installmentId: uuid("installment_id").references(() => installments.id),

    concept: paymentConceptEnum("concept").notNull(),
    amountCents: integer("amount_cents").notNull(),

    createdBy: uuid("created_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    porRecibo: index("financing_applications_receipt_idx").on(t.receiptId),
    porCuota: index("financing_applications_installment_idx").on(t.installmentId),
    porCredito: index("financing_applications_financing_idx").on(t.financingId),
  }),
);
