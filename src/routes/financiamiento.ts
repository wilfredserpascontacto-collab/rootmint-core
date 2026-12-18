/**
 * Financiamiento: vender a plazos, llevar la libreta y cobrar.
 *
 * El nucleo cobra CUENTAS (factura, abonos, saldo). Esto lleva un CALENDARIO:
 * cuotas con su fecha, su seguro y su mora. Son dos formas distintas de deber
 * plata y conviven: una ferreteria usa la primera, una automotriz las dos.
 *
 * Tres reglas que explican casi todo el archivo:
 *
 * 1. Nada es obligatorio salvo el cliente y un nombre. Se empieza con lo que
 *    hay —una cuota y un pago— y el expediente se completa despues. Cuando un
 *    dato falta, el sistema dice que falta; no inventa un numero.
 * 2. El sistema suma, no opina. Avisa que una cuota vencio; no decide solo que
 *    el cliente es moroso. Para eso esta el estado «diferida».
 * 3. Un recibo se reparte entero. La suma de lo aplicado tiene que dar lo que
 *    el cliente entrego: si no, los libros no se pueden explicar.
 */

import type { FastifyInstance } from "fastify";
import { and, asc, desc, eq, inArray, isNull, sql, type AnyColumn, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client.js";
import { customers } from "../db/schema.js";
import {
  financings,
  installments,
  financingReceipts,
  financingApplications,
} from "../db/schema-financiamiento.js";
import { logActivity } from "../lib/activity-log.js";
import { hoyEnElSalvador } from "../lib/fechas.js";
import { getUserId } from "../lib/request-context.js";
import { dia, texto } from "../lib/validar.js";
import { resumenDeCredito } from "../financiamiento/cuentas.js";
import { enElPeriodo } from "../financiamiento/fechas.js";

/** Un credito de mas de veinte millones de dolares es un dedazo, no una venta. */
const TOPE_CENTAVOS = 2_000_000_000;
const centavos = z.number().int().min(0).max(TOPE_CENTAVOS);
/** Una aplicacion puede ser negativa: asi se SACA del saldo a favor para usarlo. */
const centavosConSigno = z.number().int().min(-TOPE_CENTAVOS).max(TOPE_CENTAVOS);

const camposCredito = {
  description: z.string().trim().max(2000).nullish(),
  priceCents: centavos.nullish(),
  downPaymentCents: centavos.nullish(),
  downPaymentAt: dia.nullish(),
  installmentCents: centavos.nullish(),
  /** Cuanto de la cuota es seguro. Solo para saber: ya va dentro de la cuota. */
  insuranceCents: centavos.nullish(),
  lateFeeCents: centavos.nullish(),
  graceDays: z.number().int().min(0).max(365).nullish(),
  dueDayLabel: z.string().trim().max(120).nullish(),
  periodicity: z.enum(["mensual", "trimestral"]).optional(),
  annualRateMilli: z.number().int().min(0).max(100_000).nullish(),
  /** Cuantas CUOTAS son, no cuantos meses: en un trimestral de un año son 4. */
  termCount: z.number().int().min(1, "El plazo es de al menos una cuota.").max(600).nullish(),
  rateMode: z.enum(["saldos", "plano"]).optional(),
  creditorName: z.string().trim().max(200).nullish(),
  notes: z.string().trim().max(4000).nullish(),
};

const crearCreditoSchema = z.object({
  customerId: z.string().uuid("Falta decir de qué cliente es este crédito."),
  label: texto("el nombre del crédito", 200),
  ...camposCredito,
});

const editarCreditoSchema = z.object({
  label: texto("el nombre del crédito", 200).optional(),
  status: z.enum(["vigente", "liquidado", "anulado"]).optional(),
  ...camposCredito,
});

const cuotaSchema = z.object({
  dueDate: dia.nullish(),
  expectedCents: centavos.nullish(),
  insuranceCents: centavos.nullish(),
  lateFeeCents: centavos.nullish(),
  status: z.enum(["pendiente", "pagada", "diferida", "condonada"]).optional(),
  note: z.string().trim().max(1000).nullish(),
});

const generarSchema = z.object({
  cantidad: z.number().int().min(1, "Decí cuántas cuotas agregar.").max(360, "Son demasiadas cuotas de una vez."),
  /** De donde arranca la primera. Vacia = sigue a la ultima que ya existe. */
  desde: dia.optional(),
  expectedCents: centavos.optional(),
});

/**
 * Quitar cuotas: por seleccion, o las ultimas N.
 *
 * Las dos formas conviven porque son dos momentos distintos. «Las ultimas N»
 * es para deshacer una generacion que se fue de largo —se pidieron 108 y eran
 * 36— y ahi nadie quiere ir marcando casillas. La seleccion es para el resto.
 */
const quitarCuotasSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(360).optional(),
  cantidad: z.number().int().min(1).max(360).optional(),
}).refine((d) => !!d.ids || !!d.cantidad, {
  message: "Decí cuáles cuotas quitar, o cuántas de las últimas.",
});

/**
 * Cambiar varias cuotas de un golpe.
 *
 * Lo que se manda se aplica igual a todas las seleccionadas. Sirve para los
 * casos que de a una son impracticables: condonar las doce que quedaron
 * cuando el cliente devolvio el camion, ponerle la mora del mes a las cinco
 * que se atrasaron, o corregir el monto cuando el credito entero se genero
 * con la cuota equivocada.
 */
const cambiarCuotasSchema = z.object({
  ids: z.array(z.string().uuid()).min(1, "Elegí al menos una cuota.").max(360),
  status: z.enum(["pendiente", "diferida", "condonada"]).optional(),
  lateFeeCents: centavos.nullish(),
  expectedCents: centavos.nullish(),
  insuranceCents: centavos.nullish(),
});

/**
 * Los conceptos a los que se puede mandar plata. El seguro NO es uno: va dentro
 * de la cuota, y por eso no se puede aplicar un pago «al seguro» (migracion
 * 0019). El valor sigue existiendo en la base solo para leer filas viejas.
 */
const aplicacionSchema = z.object({
  concept: z.enum(["cuota", "mora", "capital", "favor"]),
  amountCents: centavosConSigno,
  installmentId: z.string().uuid().nullish(),
}).refine(
  /**
   * «Cuota» y «mora» hablan de UNA cuota: sin decir cual, no significan nada.
   *
   * Esto no es teoria. En la libreta de Balmore habia un pago de $316 del 24
   * de enero de 2024 guardado como «cuota» con la cuota en blanco, y esos
   * $316 eran invisibles: no bajaban ninguna fila, porque el sistema no sabia
   * cual, y tampoco figuraban a favor del cliente. Plata pagada que no estaba
   * en ningun lado.
   *
   * Capital y favor si viven sin cuota: uno abona al credito entero y el otro
   * se queda en la bolsa del cliente.
   */
  (a) => (a.concept !== "cuota" && a.concept !== "mora") || !!a.installmentId,
  { message: "Decí a qué cuota va. Un pago aplicado «a la cuota» sin decir cuál no le baja la deuda a nadie: si todavía no sabés a cuál, dejalo a favor del cliente." },
);

const reciboSchema = z.object({
  paidOn: dia,
  amountCents: centavos,
  method: z.enum(["transferencia", "deposito", "efectivo", "cheque", "otro"]).optional(),
  reference: z.string().trim().max(120).nullish(),
  notes: z.string().trim().max(1000).nullish(),
  aplicaciones: z.array(aplicacionSchema).min(1, "Decí a qué se aplica el pago."),
});

const anularSchema = z.object({
  reason: z.string().trim().min(3, "Escribí por qué se anula (al menos unas palabras).").max(500),
});

const quitarRecibosSchema = z.object({
  ids: z.array(z.string().uuid()).min(1, "Elegí al menos un pago.").max(200),
});

const TILDES = "áéíóúüñÁÉÍÓÚÜÑ";
const LLANAS = "aeiouunAEIOUUN";

/**
 * Buscar sin tildes y sin mayusculas.
 *
 * En las libretas viejas el mismo apellido aparece escrito de tres formas
 * —«Guitiérrez», «Gutierrez», «Gutiérres»— y una clienta esta anotada como
 * «Milagro del Cármen», con una tilde que no va. Un buscador literal no la
 * encuentra nunca.
 *
 * Se hace con `translate`, que viene en Postgres, y no con la extension
 * `unaccent`, que habria que instalar en la base de cada cliente: una cosa
 * mas que puede faltar el dia del despliegue y que nadie sabria por que.
 */
function quitarTildes(s: string) {
  let r = "";
  for (const c of s) {
    const i = TILDES.indexOf(c);
    r += i === -1 ? c : (LLANAS[i] ?? c);
  }
  return r.toLowerCase();
}


async function cargarCredito(id: string, hoy: string) {
  const [credito] = await db
    .select()
    .from(financings)
    .where(and(eq(financings.id, id), isNull(financings.deletedAt)))
    .limit(1);
  if (!credito) return null;

  const cuotas = await db
    .select()
    .from(installments)
    .where(and(eq(installments.financingId, id), isNull(installments.deletedAt)))
    .orderBy(asc(installments.number));

  const aplicaciones = await db
    .select({ a: financingApplications })
    .from(financingApplications)
    .innerJoin(financingReceipts, eq(financingReceipts.id, financingApplications.receiptId))
    .where(
      and(
        eq(financingApplications.financingId, id),
        isNull(financingReceipts.deletedAt),
        isNull(financingReceipts.annulledAt),
      ),
    );

  return { credito, resumen: resumenDeCredito(credito, cuotas, aplicaciones.map((f) => f.a), hoy) };
}

/**
 * Cuales de estas cuotas ya tienen plata encima.
 *
 * Una cuota con pagos aplicados no se quita. Borrarla dejaria las
 * aplicaciones apuntando a una fila que ya no existe, y el estado de cuenta
 * del cliente perderia la explicacion de a donde se fue su dinero. Si el pago
 * estuvo mal, primero se anula el recibo; entonces si se puede quitar.
 */
/** El dia del mes que manda el contrato, leido de las cuotas ya fechadas. */
function diaDePagoDelPlan(fechas: (string | null)[]): number | null {
  const dias = fechas.filter((f): f is string => !!f).map((f) => Number(f.slice(8, 10)));
  return dias.length ? Math.max(...dias) : null;
}

async function cuotasConPagos(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const filas = await db
    .select({ id: financingApplications.installmentId })
    .from(financingApplications)
    .innerJoin(financingReceipts, eq(financingReceipts.id, financingApplications.receiptId))
    .where(
      and(
        inArray(financingApplications.installmentId, ids),
        isNull(financingReceipts.deletedAt),
        isNull(financingReceipts.annulledAt),
      ),
    );
  return new Set(filas.map((f) => f.id).filter((x): x is string => !!x));
}

export async function financiamientoRoutes(app: FastifyInstance) {
  /**
   * La lista: quien me debe.
   *
   * Es la pantalla que el dueño abre en la mañana, asi que ordena por lo que
   * duele: primero los que deben mas. `q` busca por nombre, telefono y por lo
   * que se vendio, sin tildes ni mayusculas —en las libretas viejas el mismo
   * apellido aparece escrito de tres formas.
   */
  app.get("/financiamientos", async (req) => {
    const { customerId, q, estado, incluirCerrados } = req.query as {
      customerId?: string;
      q?: string;
      estado?: string;
      incluirCerrados?: string;
    };
    const hoy = hoyEnElSalvador();

    const condiciones: SQL[] = [isNull(financings.deletedAt), isNull(customers.deletedAt)];
    if (customerId) condiciones.push(eq(financings.customerId, customerId));
    if (incluirCerrados !== "true") condiciones.push(eq(financings.status, "vigente"));
    if (q && q.trim()) {
      const aguja = `%${quitarTildes(q.trim())}%`;
      const plano = (col: AnyColumn) => sql`translate(lower(coalesce(${col}, '')), ${TILDES}, ${LLANAS})`;
      condiciones.push(
        sql`(${plano(customers.name)} LIKE ${aguja}
          OR ${plano(financings.label)} LIKE ${aguja}
          OR ${plano(financings.description)} LIKE ${aguja}
          OR ${plano(customers.phone)} LIKE ${aguja})`,
      );
    }

    const filas = await db
      .select({ c: financings, clienteId: customers.id, clienteNombre: customers.name })
      .from(financings)
      .innerJoin(customers, eq(customers.id, financings.customerId))
      .where(and(...condiciones))
      .orderBy(asc(customers.name))
      .limit(500);

    if (filas.length === 0) return [];

    const ids = filas.map((f) => f.c.id);
    const cuotas = await db
      .select()
      .from(installments)
      .where(and(inArray(installments.financingId, ids), isNull(installments.deletedAt)));
    const aplicaciones = await db
      .select({ a: financingApplications })
      .from(financingApplications)
      .innerJoin(financingReceipts, eq(financingReceipts.id, financingApplications.receiptId))
      .where(
        and(
          inArray(financingApplications.financingId, ids),
          isNull(financingReceipts.deletedAt),
          isNull(financingReceipts.annulledAt),
        ),
      );

    const lista = filas.map((f) => {
      const r = resumenDeCredito(
        f.c,
        cuotas.filter((c) => c.financingId === f.c.id),
        aplicaciones.map((x) => x.a).filter((a) => a.financingId === f.c.id),
        hoy,
      );
      // La lista no manda la libreta entera: son 500 créditos por 72 cuotas.
      return {
        id: f.c.id,
        label: f.c.label,
        description: f.c.description,
        installmentCents: f.c.installmentCents,
        customer: { id: f.clienteId, name: f.clienteNombre },
        estado: r.estado,
        cuotasSinFecha: r.cuotasSinFecha,
        cuotasPagadas: r.cuotasPagadas,
        cuotasQueFaltan: r.cuotasQueFaltan,
        saldoCapitalCents: r.saldoCapitalCents,
        facturadoCents: r.facturadoCents,
        pagadoCents: r.pagadoCents,
        vencidoCents: r.vencidoCents,
        cuotasVencidas: r.cuotasVencidas,
        diferidoCents: r.diferidoCents,
        moraPendienteCents: r.moraPendienteCents,
        favorCents: r.favorCents,
        faltaTotalCents: r.faltaTotalCents,
        debeHoyCents: r.debeHoyCents,
      };
    });

    const filtrada = estado && estado !== "todos" ? lista.filter((l) => l.estado === estado) : lista;
    return filtrada.sort((a, b) => b.debeHoyCents - a.debeHoyCents);
  });

  app.post("/financiamientos", async (req, reply) => {
    const datos = crearCreditoSchema.safeParse(req.body);
    if (!datos.success) return reply.code(400).send({ error: datos.error.issues[0]!.message });

    const [cliente] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.id, datos.data.customerId), isNull(customers.deletedAt)))
      .limit(1);
    if (!cliente) return reply.code(404).send({ error: "Ese cliente no existe." });

    const userId = getUserId(req);
    const creado = await db.transaction(async (tx) => {
      const [fila] = await tx.insert(financings).values({ ...datos.data, createdBy: userId }).returning();
      await logActivity(tx, {
        userId,
        entity: "financing",
        entityId: fila!.id,
        action: "create",
        newValues: fila,
      });
      return fila!;
    });
    return reply.code(201).send(creado);
  });

  /** La ficha completa: el credito, su libreta y los totales calculados. */
  app.get("/financiamientos/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const cargado = await cargarCredito(id, hoyEnElSalvador());
    if (!cargado) return reply.code(404).send({ error: "Ese crédito no existe." });
    return { ...cargado.credito, ...cargado.resumen };
  });

  app.patch("/financiamientos/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const datos = editarCreditoSchema.safeParse(req.body);
    if (!datos.success) return reply.code(400).send({ error: datos.error.issues[0]!.message });

    const [antes] = await db
      .select()
      .from(financings)
      .where(and(eq(financings.id, id), isNull(financings.deletedAt)))
      .limit(1);
    if (!antes) return reply.code(404).send({ error: "Ese crédito no existe." });

    const userId = getUserId(req);
    return db.transaction(async (tx) => {
      const [fila] = await tx
        .update(financings)
        .set({ ...datos.data, updatedAt: new Date() })
        .where(eq(financings.id, id))
        .returning();
      await logActivity(tx, {
        userId,
        entity: "financing",
        entityId: id,
        action: "update",
        oldValues: antes,
        newValues: fila,
      });
      return fila!;
    });
  });

  /** Baja logica, como todo en el sistema: el credito deja de verse y nada se pierde. */
  app.delete("/financiamientos/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const userId = getUserId(req);
    const [fila] = await db
      .update(financings)
      .set({ deletedAt: new Date() })
      .where(and(eq(financings.id, id), isNull(financings.deletedAt)))
      .returning();
    if (!fila) return reply.code(404).send({ error: "Ese crédito no existe." });
    await logActivity(db, { userId, entity: "financing", entityId: id, action: "delete", oldValues: fila });
    return { ok: true };
  });

  /**
   * Agregar filas a la libreta.
   *
   * Nadie va a teclear 72 fechas a mano. Esto arma las que faltan siguiendo la
   * periodicidad del credito; despues cada fila se corrige sola si hace falta,
   * porque la vida real no respeta el calendario.
   */
  app.post("/financiamientos/:id/cuotas", async (req, reply) => {
    const { id } = req.params as { id: string };
    const datos = generarSchema.safeParse(req.body);
    if (!datos.success) return reply.code(400).send({ error: datos.error.issues[0]!.message });

    const [credito] = await db
      .select()
      .from(financings)
      .where(and(eq(financings.id, id), isNull(financings.deletedAt)))
      .limit(1);
    if (!credito) return reply.code(404).send({ error: "Ese crédito no existe." });

    const existentes = await db
      .select()
      .from(installments)
      .where(and(eq(installments.financingId, id), isNull(installments.deletedAt)))
      .orderBy(desc(installments.number))
      .limit(1);

    const ultima = existentes[0];
    const mensual = (credito.periodicity ?? "mensual") === "mensual";
    const paso = mensual ? 1 : 3;

    // El dia del mes lo manda la PRIMERA cuota, no la ultima. Si la de febrero
    // quedo en 28 porque el mes es corto, las que siguen vuelven al 29.
    const [primera] = await db
      .select({ dueDate: installments.dueDate })
      .from(installments)
      .where(and(eq(installments.financingId, id), isNull(installments.deletedAt)))
      .orderBy(asc(installments.number))
      .limit(1);

    /**
     * Sin fecha no se arma calendario. Y no es una formalidad.
     *
     * Una cuota sin fecha no vence nunca: no entra en lo vencido, no suma a lo
     * que el cliente debe hoy, y el credito dice «al dia» para siempre aunque
     * no se haya pagado nada. Tampoco se le puede avisar a nadie que le toca
     * pagar, porque no hay dia que avisar.
     *
     * La fecha de la primera cuota es un dato del contrato, no algo que el
     * sistema deba adivinar. De ella sale el dia de pago y, con el, todas las
     * demas fechas.
     */
    if (!datos.data.desde && !ultima?.dueDate) {
      return reply.code(400).send({
        error:
          "Decí desde qué fecha arranca la primera cuota, la que dice el contrato. " +
          "De ahí salen el día de pago y todas las fechas que siguen.",
      });
    }

    const base = datos.data.desde ?? ultima?.dueDate ?? null;
    const ancla = Number((datos.data.desde ?? primera?.dueDate ?? "").slice(8, 10)) || null;
    // Con fecha dada, la primera nueva es esa misma; sin ella, un periodo
    // despues de la ultima que ya existe.
    const salto = datos.data.desde ? 0 : 1;

    let numero = (ultima?.number ?? 0) + 1;
    const esperado = datos.data.expectedCents ?? credito.installmentCents ?? null;

    const nuevas = [];
    for (let i = 0; i < datos.data.cantidad; i++) {
      nuevas.push({
        financingId: id,
        number: numero,
        dueDate: base && ancla ? enElPeriodo(base, (i + salto) * paso, ancla) : null,
        expectedCents: esperado,
        insuranceCents: credito.insuranceCents ?? null,
        createdBy: getUserId(req),
      });
      numero++;
    }

    const filas = await db.insert(installments).values(nuevas).returning();
    return reply.code(201).send(filas);
  });

  app.patch("/cuotas/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const datos = cuotaSchema.safeParse(req.body);
    if (!datos.success) return reply.code(400).send({ error: datos.error.issues[0]!.message });

    const [antes] = await db
      .select()
      .from(installments)
      .where(and(eq(installments.id, id), isNull(installments.deletedAt)))
      .limit(1);
    if (!antes) return reply.code(404).send({ error: "Esa cuota no existe." });

    const userId = getUserId(req);
    return db.transaction(async (tx) => {
      const [fila] = await tx
        .update(installments)
        .set({ ...datos.data, updatedAt: new Date() })
        .where(eq(installments.id, id))
        .returning();
      await logActivity(tx, {
        userId,
        entity: "installment",
        entityId: id,
        action: "update",
        oldValues: antes,
        newValues: fila,
      });
      return fila!;
    });
  });

  app.delete("/cuotas/:id", async (req, reply) => {
    const { id } = req.params as { id: string };

    const conPagos = await cuotasConPagos([id]);
    if (conPagos.has(id)) {
      return reply.code(409).send({
        error:
          "Esa cuota ya tiene pagos aplicados, así que no se puede quitar. " +
          "Si el pago estuvo mal, anulalo primero y después quitá la cuota.",
      });
    }

    const [fila] = await db
      .update(installments)
      .set({ deletedAt: new Date() })
      .where(and(eq(installments.id, id), isNull(installments.deletedAt)))
      .returning();
    if (!fila) return reply.code(404).send({ error: "Esa cuota no existe." });
    await logActivity(db, {
      userId: getUserId(req),
      entity: "installment",
      entityId: id,
      action: "delete",
      oldValues: fila,
    });
    return { ok: true };
  });

  /**
   * Quitar las ultimas N cuotas de un credito.
   *
   * Existe por un caso real: se generaron 108 cuotas de un tiron y habia que
   * volver atras. Quitarlas de una en una son 108 clics, y eso no lo hace
   * nadie: se deja el calendario mal y el sistema entero deja de servir.
   *
   * Va desde la ultima hacia atras y se detiene en la primera que tenga pagos
   * aplicados. Nunca salta sobre una cuota pagada para borrar las de mas
   * atras: eso dejaria huecos en la numeracion del calendario.
   */
  app.post("/financiamientos/:id/cuotas/quitar", async (req, reply) => {
    const { id } = req.params as { id: string };
    const datos = quitarCuotasSchema.safeParse(req.body);
    if (!datos.success) return reply.code(400).send({ error: datos.error.issues[0]!.message });

    const cuotas = await db
      .select({ id: installments.id, number: installments.number })
      .from(installments)
      .where(and(eq(installments.financingId, id), isNull(installments.deletedAt)))
      .orderBy(desc(installments.number));
    if (!cuotas.length) return reply.code(404).send({ error: "Ese crédito no tiene cuotas." });

    const porSeleccion = !!datos.data.ids;
    const elegidas = new Set(datos.data.ids ?? []);
    const candidatas = porSeleccion
      ? cuotas.filter((c) => elegidas.has(c.id))
      : cuotas.slice(0, datos.data.cantidad);
    if (!candidatas.length) {
      return reply.code(404).send({ error: "Ninguna de esas cuotas es de este crédito." });
    }

    const conPagos = await cuotasConPagos(candidatas.map((c) => c.id));

    /**
     * Las que tienen pagos encima no se tocan.
     *
     * Por seleccion se saltan y se quitan las demas: si alguien marco veinte y
     * tres tienen pagos, quitar diecisiete y avisar es mas util que no hacer
     * nada. Por «ultimas N» se corta en la primera, porque ahi el orden es el
     * sentido: saltarsela dejaria un hueco en la numeracion.
     */
    const aQuitar: string[] = [];
    for (const c of candidatas) {
      if (conPagos.has(c.id)) {
        if (porSeleccion) continue;
        break;
      }
      aQuitar.push(c.id);
    }
    if (!aQuitar.length) {
      return reply.code(409).send({
        error: porSeleccion
          ? "Todas las que elegiste ya tienen pagos aplicados. Anulá el pago primero."
          : "La última cuota ya tiene pagos aplicados, así que no se puede quitar. Anulá el pago primero.",
      });
    }

    const userId = getUserId(req);
    await db.transaction(async (tx) => {
      await tx
        .update(installments)
        .set({ deletedAt: new Date() })
        .where(inArray(installments.id, aQuitar));
      await logActivity(tx, {
        userId,
        entity: "financing",
        entityId: id,
        action: "update",
        newValues: { cuotasQuitadas: aQuitar.length },
      });
    });

    return { quitadas: aQuitar.length, conservadas: candidatas.length - aQuitar.length };
  });

  /**
   * Cambiar varias cuotas a la vez.
   *
   * Un credito de 38 cuotas generado con el monto equivocado son 38 ediciones
   * de a una, y eso no lo hace nadie: se deja el calendario mal y el sistema
   * deja de servir. Lo mismo para condonar las doce que quedaron cuando el
   * cliente devolvio el camion.
   *
   * Lo que no se toca es lo que ya tiene plata encima. Cambiarle el monto a
   * una cuota cobrada seria reescribir lo que de verdad paso: el cliente pago
   * $316 porque eso decia, y dejarla en $361 le inventaria una deuda que
   * nunca se le cobro. Esas se corrigen de a una, a conciencia.
   */
  app.post("/financiamientos/:id/cuotas/cambiar", async (req, reply) => {
    const { id } = req.params as { id: string };
    const datos = cambiarCuotasSchema.safeParse(req.body);
    if (!datos.success) return reply.code(400).send({ error: datos.error.issues[0]!.message });

    const { ids, ...cambios } = datos.data;
    const hayCambios = Object.values(cambios).some((v) => v !== undefined);
    if (!hayCambios) return reply.code(400).send({ error: "Decí qué querés cambiarles." });

    const suyas = await db
      .select({ id: installments.id })
      .from(installments)
      .where(
        and(
          eq(installments.financingId, id),
          isNull(installments.deletedAt),
          inArray(installments.id, ids),
        ),
      );
    if (!suyas.length) {
      return reply.code(404).send({ error: "Ninguna de esas cuotas es de este crédito." });
    }

    /** El monto solo se puede cambiar donde todavia no entro plata. */
    const tocaElMonto = cambios.expectedCents !== undefined || cambios.insuranceCents !== undefined;
    const conPagos = tocaElMonto ? await cuotasConPagos(suyas.map((c) => c.id)) : new Set<string>();
    const aCambiar = suyas.map((c) => c.id).filter((x) => !conPagos.has(x));
    if (!aCambiar.length) {
      return reply.code(409).send({
        error: "Todas las que elegiste ya tienen pagos aplicados, así que no se les puede cambiar el monto.",
      });
    }

    const userId = getUserId(req);
    await db.transaction(async (tx) => {
      await tx
        .update(installments)
        .set({ ...cambios, updatedAt: new Date() })
        .where(inArray(installments.id, aCambiar));
      await logActivity(tx, {
        userId,
        entity: "financing",
        entityId: id,
        action: "update",
        newValues: { cuotasCambiadas: aCambiar.length, cambios },
      });
    });

    return { cambiadas: aCambiar.length, conservadas: suyas.length - aCambiar.length };
  });

  /**
   * Registrar un pago.
   *
   * Entra UN monto —lo que el cliente entrego de verdad— y se reparte entre
   * cuota, mora, seguro, abono a capital y lo que quede a favor. El reparto
   * tiene que sumar exactamente lo entregado: lo que sobra se guarda como
   * «favor», y para USAR un saldo a favor viejo se manda una aplicacion de
   * concepto «favor» en NEGATIVO, que es sacarlo de la bolsa.
   *
   * Se avisa antes que impedir, salvo donde los libros quedarian sin
   * explicacion: ahi si se impide.
   */
  app.post("/financiamientos/:id/recibos", async (req, reply) => {
    const { id } = req.params as { id: string };
    const datos = reciboSchema.safeParse(req.body);
    if (!datos.success) return reply.code(400).send({ error: datos.error.issues[0]!.message });

    const hoy = hoyEnElSalvador();
    const cargado = await cargarCredito(id, hoy);
    if (!cargado) return reply.code(404).send({ error: "Ese crédito no existe." });

    const { aplicaciones, ...recibo } = datos.data;
    const repartido = aplicaciones.reduce((t, a) => t + a.amountCents, 0);
    if (repartido !== recibo.amountCents) {
      const falta = recibo.amountCents - repartido;
      return reply.code(400).send({
        error:
          falta > 0
            ? `Quedan ${(falta / 100).toFixed(2)} sin asignar. Mandalos a una cuota, a la mora, a capital o dejalos a favor del cliente.`
            : `Se repartieron ${(-falta / 100).toFixed(2)} de más de lo que el cliente entregó.`,
      });
    }

    const sacadoDelFavor = -aplicaciones
      .filter((a) => a.concept === "favor" && a.amountCents < 0)
      .reduce((t, a) => t + a.amountCents, 0);
    if (sacadoDelFavor > cargado.resumen.favorCents) {
      return reply.code(400).send({
        error: `El cliente tiene ${(cargado.resumen.favorCents / 100).toFixed(2)} a favor y se están usando ${(sacadoDelFavor / 100).toFixed(2)}.`,
      });
    }

    const idsCuota = aplicaciones.map((a) => a.installmentId).filter((x): x is string => !!x);
    if (idsCuota.length) {
      const propias = new Set(cargado.resumen.cuotas.map((c) => c.id));
      const ajena = idsCuota.find((x) => !propias.has(x));
      if (ajena) return reply.code(400).send({ error: "Una de las cuotas no es de este crédito." });
    }

    const userId = getUserId(req);
    const guardado = await db.transaction(async (tx) => {
      const [fila] = await tx
        .insert(financingReceipts)
        .values({ ...recibo, customerId: cargado.credito.customerId, createdBy: userId })
        .returning();
      await tx.insert(financingApplications).values(
        aplicaciones.map((a) => ({
          receiptId: fila!.id,
          financingId: id,
          installmentId: a.installmentId ?? null,
          concept: a.concept,
          amountCents: a.amountCents,
          createdBy: userId,
        })),
      );
      await logActivity(tx, {
        userId,
        entity: "financing_receipt",
        entityId: fila!.id,
        action: "create",
        newValues: { recibo: fila, aplicaciones },
      });
      return fila!;
    });

    const despues = await cargarCredito(id, hoy);
    return reply.code(201).send({ recibo: guardado, resumen: despues?.resumen });
  });

  /**
   * Los pagos anotados de un credito, del mas nuevo al mas viejo.
   *
   * Existe porque sin esto los pagos desaparecian dentro de los totales: se
   * anotaba uno y no habia donde volver a verlo, y por lo tanto tampoco donde
   * corregirlo si el monto habia salido mal.
   */
  app.get("/financiamientos/:id/pagos", async (req, reply) => {
    const { id } = req.params as { id: string };
    const [credito] = await db
      .select({ id: financings.id })
      .from(financings)
      .where(and(eq(financings.id, id), isNull(financings.deletedAt)))
      .limit(1);
    if (!credito) return reply.code(404).send({ error: "Ese crédito no existe." });

    const recibos = await db
      .select()
      .from(financingReceipts)
      .innerJoin(
        financingApplications,
        eq(financingApplications.receiptId, financingReceipts.id),
      )
      .where(
        and(
          eq(financingApplications.financingId, id),
          isNull(financingReceipts.deletedAt),
          isNull(financingReceipts.annulledAt),
        ),
      )
      .orderBy(desc(financingReceipts.paidOn));

    // El join trae una fila por aplicacion: se agrupan por pago.
    const porPago = new Map<string, { pago: typeof recibos[number]["financing_receipts"]; aplicaciones: typeof recibos[number]["financing_applications"][] }>();
    for (const f of recibos) {
      const r = f.financing_receipts;
      const a = f.financing_applications;
      const acc = porPago.get(r.id) ?? { pago: r, aplicaciones: [] };
      acc.aplicaciones.push(a);
      porPago.set(r.id, acc);
    }

    return [...porPago.values()].map(({ pago, aplicaciones }) => ({
      id: pago.id,
      paidOn: pago.paidOn,
      amountCents: pago.amountCents,
      method: pago.method,
      reference: pago.reference,
      notes: pago.notes,
      aplicaciones: aplicaciones.map((a) => ({
        concept: a.concept,
        amountCents: a.amountCents,
        installmentId: a.installmentId,
      })),
    }));
  });

  /**
   * Corregir un pago ya anotado.
   *
   * Esto es una libreta de pagos, no un emisor de recibos: si el monto salio
   * mal se cambia, igual que se corrige una celda en la hoja de Excel de donde
   * vienen estos datos. No hace falta anular nada ni escribir un motivo.
   *
   * Lo unico que no se afloja es la regla de siempre: el reparto tiene que
   * sumar exactamente lo que el cliente entrego. Si al corregir el monto el
   * reparto viejo ya no cuadra, se manda uno nuevo.
   *
   * El cambio queda en la bitacora con el valor anterior, sin pedirle nada a
   * quien corrige.
   */
  app.patch("/recibos/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const datos = reciboSchema.safeParse(req.body);
    if (!datos.success) return reply.code(400).send({ error: datos.error.issues[0]!.message });

    const [antes] = await db
      .select()
      .from(financingReceipts)
      .where(
        and(
          eq(financingReceipts.id, id),
          isNull(financingReceipts.deletedAt),
          isNull(financingReceipts.annulledAt),
        ),
      )
      .limit(1);
    if (!antes) return reply.code(404).send({ error: "Ese pago no existe o fue anulado." });

    const [cual] = await db
      .select({ financingId: financingApplications.financingId })
      .from(financingApplications)
      .where(eq(financingApplications.receiptId, id))
      .limit(1);
    if (!cual?.financingId) {
      return reply.code(404).send({ error: "Ese pago no está aplicado a ningún crédito." });
    }
    const financingId = cual.financingId;

    const hoy = hoyEnElSalvador();
    const cargado = await cargarCredito(financingId, hoy);
    if (!cargado) return reply.code(404).send({ error: "Ese crédito no existe." });

    const { aplicaciones, ...recibo } = datos.data;
    const repartido = aplicaciones.reduce((t, a) => t + a.amountCents, 0);
    if (repartido !== recibo.amountCents) {
      const falta = recibo.amountCents - repartido;
      return reply.code(400).send({
        error:
          falta > 0
            ? `Quedan ${(falta / 100).toFixed(2)} sin asignar. Mandalos a una cuota, a la mora, a capital o dejalos a favor del cliente.`
            : `Se repartieron ${(-falta / 100).toFixed(2)} de más de lo que el cliente entregó.`,
      });
    }

    const propias = new Set(cargado.resumen.cuotas.map((c) => c.id));
    const ajena = aplicaciones
      .map((a) => a.installmentId)
      .filter((x): x is string => !!x)
      .find((x) => !propias.has(x));
    if (ajena) return reply.code(400).send({ error: "Una de las cuotas no es de este crédito." });

    /**
     * No se puede sacar del saldo a favor mas de lo que hay. Al anotar un pago
     * esto ya se comprobaba; al corregirlo se habia quedado sin comprobar, y
     * por ahi el saldo podia terminar en negativo.
     *
     * El saldo disponible se mide SIN las aplicaciones de este mismo pago,
     * porque se van a reemplazar: si no, un pago que ya tenia $316 a favor se
     * estaria midiendo contra su propio aporte.
     */
    const suyas = await db
      .select({ concept: financingApplications.concept, amountCents: financingApplications.amountCents })
      .from(financingApplications)
      .where(eq(financingApplications.receiptId, id));
    const favorDeEstePago = suyas
      .filter((a) => a.concept === "favor")
      .reduce((t, a) => t + a.amountCents, 0);
    const favorDisponible = cargado.resumen.favorCents - favorDeEstePago;

    const sacadoDelFavor = -aplicaciones
      .filter((a) => a.concept === "favor" && a.amountCents < 0)
      .reduce((t, a) => t + a.amountCents, 0);
    if (sacadoDelFavor > favorDisponible) {
      return reply.code(400).send({
        error: `El cliente tiene ${(Math.max(0, favorDisponible) / 100).toFixed(2)} a favor y se están usando ${(sacadoDelFavor / 100).toFixed(2)}.`,
      });
    }

    const userId = getUserId(req);
    const guardado = await db.transaction(async (tx) => {
      const [fila] = await tx
        .update(financingReceipts)
        .set(recibo)
        .where(eq(financingReceipts.id, id))
        .returning();

      // El reparto viejo se reemplaza entero: corregir el monto casi siempre
      // cambia a donde va cada parte, y dejar mitad y mitad seria peor.
      await tx.delete(financingApplications).where(eq(financingApplications.receiptId, id));
      await tx.insert(financingApplications).values(
        aplicaciones.map((a) => ({
          receiptId: id,
          financingId,
          installmentId: a.installmentId ?? null,
          concept: a.concept,
          amountCents: a.amountCents,
          createdBy: userId,
        })),
      );

      await logActivity(tx, {
        userId,
        entity: "financing_receipt",
        entityId: id,
        action: "update",
        oldValues: antes,
        newValues: { recibo: fila, aplicaciones },
      });
      return fila!;
    });

    const despues = await cargarCredito(financingId, hoy);
    return { recibo: guardado, resumen: despues?.resumen };
  });

  /** Un recibo equivocado no se borra: se anula con su motivo y deja de contar. */
  app.post("/recibos/:id/anular", async (req, reply) => {
    const { id } = req.params as { id: string };
    const datos = anularSchema.safeParse(req.body);
    if (!datos.success) return reply.code(400).send({ error: datos.error.issues[0]!.message });

    const userId = getUserId(req);
    const [fila] = await db
      .update(financingReceipts)
      .set({ annulledAt: new Date(), annulledBy: userId, annulReason: datos.data.reason })
      .where(
        and(
          eq(financingReceipts.id, id),
          isNull(financingReceipts.deletedAt),
          isNull(financingReceipts.annulledAt),
        ),
      )
      .returning();
    if (!fila) return reply.code(404).send({ error: "Ese pago no existe o ya estaba anulado." });

    await logActivity(db, {
      userId,
      entity: "financing_receipt",
      entityId: id,
      action: "update",
      newValues: { anulado: true, motivo: datos.data.reason },
    });
    return fila;
  });

  /**
   * Borrar un pago.
   *
   * Anular y borrar no son lo mismo, y hacen falta los dos.
   *
   * Se ANULA el cheque que rebotó: hubo plata, dejó de haberla, y el motivo
   * tiene que quedar escrito porque el cliente va a preguntar por qué le
   * volvió a subir la deuda.
   *
   * Se BORRA el dato que nunca debió existir: el monto mal tecleado hace dos
   * minutos, el mismo pago cargado dos veces, la fila que entró torcida en una
   * importación. Pedir un motivo ahí es obligar a alguien a dejar escrito
   * «me equivoqué» para siempre, al lado de un pago que nunca pasó.
   *
   * El borrado es suave y la fila entera queda en la bitácora, así que el
   * rastro no se pierde: lo que se pierde es el ruido en el estado de cuenta.
   */
  app.delete("/recibos/:id", async (req, reply) => {
    const { id } = req.params as { id: string };

    // El recibo no guarda a qué crédito pertenece: eso vive en sus
    // aplicaciones. Se busca antes de borrarlo para poder devolver el resumen
    // ya recalculado y que la pantalla no tenga que adivinar.
    const [deQuien] = await db
      .select({ financingId: financingApplications.financingId })
      .from(financingApplications)
      .where(eq(financingApplications.receiptId, id))
      .limit(1);

    const [fila] = await db
      .update(financingReceipts)
      .set({ deletedAt: new Date() })
      .where(and(eq(financingReceipts.id, id), isNull(financingReceipts.deletedAt)))
      .returning();
    if (!fila) return reply.code(404).send({ error: "Ese pago no existe o ya estaba borrado." });

    await logActivity(db, {
      userId: getUserId(req),
      entity: "financing_receipt",
      entityId: id,
      action: "delete",
      oldValues: fila,
    });

    const despues = deQuien?.financingId
      ? await cargarCredito(deQuien.financingId, hoyEnElSalvador())
      : null;
    return { ok: true, resumen: despues?.resumen };
  });

  /**
   * Borrar varios pagos de un crédito de un golpe.
   *
   * De a uno son muchos clics para el caso que de verdad ocurre: una carga que
   * salió mal y hay que rehacerla entera. Y mientras se borra de a uno, el
   * estado de cuenta va pasando por saldos que nunca existieron.
   *
   * Solo toca los pagos de ESE crédito. Si alguien manda un id de otro, se
   * salta y se avisa cuántos quedaron fuera, en vez de no hacer nada.
   */
  app.post("/financiamientos/:id/recibos/quitar", async (req, reply) => {
    const { id } = req.params as { id: string };
    const datos = quitarRecibosSchema.safeParse(req.body);
    if (!datos.success) return reply.code(400).send({ error: datos.error.issues[0]!.message });

    // Cuáles de los ids mandados son de verdad de este crédito. Se sabe por
    // las aplicaciones, que es donde vive el vínculo.
    const filas = await db
      .selectDistinct({ id: financingReceipts.id })
      .from(financingReceipts)
      .innerJoin(
        financingApplications,
        eq(financingApplications.receiptId, financingReceipts.id),
      )
      .where(
        and(
          eq(financingApplications.financingId, id),
          inArray(financingReceipts.id, datos.data.ids),
          isNull(financingReceipts.deletedAt),
        ),
      );
    const propios = filas;

    if (!propios.length) {
      return reply.code(404).send({ error: "Ninguno de esos pagos es de este crédito." });
    }

    const ids = propios.map((f) => f.id);
    const borrados = await db
      .update(financingReceipts)
      .set({ deletedAt: new Date() })
      .where(inArray(financingReceipts.id, ids))
      .returning();

    const userId = getUserId(req);
    for (const fila of borrados) {
      await logActivity(db, {
        userId,
        entity: "financing_receipt",
        entityId: fila.id,
        action: "delete",
        oldValues: fila,
      });
    }

    const ajenos = datos.data.ids.length - ids.length;
    const despues = await cargarCredito(id, hoyEnElSalvador());
    return { borrados: ids.length, ajenos, resumen: despues?.resumen };
  });

  /**
   * El estado de cuenta: el papel que se le entrega al cliente.
   *
   * No lleva las notas internas de las cuotas. En la libreta una fila puede
   * decir «a verificar» o «mora cancelada con abono»; eso es para quien cobra.
   * Un papel que ve el cliente con apuntes internos tarde o temprano dice algo
   * que no debia.
   */
  app.get("/financiamientos/:id/estado-cuenta", async (req, reply) => {
    const { id } = req.params as { id: string };
    const hoy = hoyEnElSalvador();
    const cargado = await cargarCredito(id, hoy);
    if (!cargado) return reply.code(404).send({ error: "Ese crédito no existe." });

    const [cliente] = await db
      .select({ id: customers.id, name: customers.name, phone: customers.phone })
      .from(customers)
      .where(eq(customers.id, cargado.credito.customerId))
      .limit(1);

    const r = cargado.resumen;
    return {
      corte: hoy,
      cliente,
      credito: {
        label: cargado.credito.label,
        description: cargado.credito.description,
        installmentCents: cargado.credito.installmentCents,
        /** De la cuota, cuanto es seguro. Ya va adentro: es desglose, no un cargo. */
        insuranceCents: cargado.credito.insuranceCents,
        /**
         * El dia de pago sale del calendario, no de un campo tecleado.
         *
         * Se toma el MAYOR dia del mes entre las cuotas fechadas: un credito
         * que se paga el 30 tiene su cuota de febrero el 28 porque el mes no
         * llega, y leer esa fila diria «paga 28». El recorte de fin de mes
         * solo baja el dia, nunca lo sube, asi que el mayor es el del
         * contrato.
         */
        diaDePago: diaDePagoDelPlan(r.cuotas.map((c) => c.dueDate)),
        periodicity: cargado.credito.periodicity,
      },
      /** Lo que de verdad entrego, mora incluida: el numero que el cliente reconoce. */
      entregadoCents: r.entregadoCents,
      /** De todo el plan, cuanto es seguro y cuanto financiamiento. */
      seguroDelPlanCents: r.seguroDelPlanCents,
      sinSeguroDelPlanCents: r.sinSeguroDelPlanCents,
      llevaPagadoCents: r.pagadoCents,
      /**
       * De lo que lleva pagado, cuanto fue seguro y cuanto financiamiento.
       *
       * La hoja del cliente SI los muestra. El contrato desglosa la cuota de
       * esa manera, y decir «$2,271.52 abonados al credito» cuando $340.00
       * fueron a la aseguradora es escribir un numero que la hoja misma
       * contradice mas abajo.
       */
      seguroPagadoCents: r.seguroPagadoCents,
      abonadoAlCapitalCents: r.abonadoAlCapitalCents,
      cuotasPagadas: r.cuotas.filter((c) => c.faltanteCents === 0 && (c.expectedCents ?? 0) > 0).length,
      leFaltaPagarCents: r.faltaTotalCents,
      /** Cuando no hay precio cargado, esto explica por que no hay total. */
      sinCalendario: r.faltaTotalCents === null,
      vencidoCents: r.vencidoCents,
      diferidoCents: r.diferidoCents,
      moraPendienteCents: r.moraPendienteCents,
      favorCents: r.favorCents,
      estado: r.estado,
      cuotas: r.cuotas.map((c) => ({
        number: c.number,
        dueDate: c.dueDate,
        expectedCents: c.expectedCents,
        pagadoCents: c.pagadoCents,
        status: c.status,
      })),
    };
  });
}
