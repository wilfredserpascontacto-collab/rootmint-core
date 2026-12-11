/**
 * Importa la cartera de creditos de ML Motors desde `datos-carga.json`.
 *
 * Por que un script y no la pantalla: son 35 creditos y 100 cuotas con
 * historial. A ese volumen, teclear es garantia de error, y un pago mal
 * anotado cuesta caro deshacerlo porque el sistema no deja cambiar una cuota
 * que ya tiene plata encima.
 *
 * Tres reglas que explican el archivo:
 *
 * 1. NO INVENTA. Lo que el expediente no dice, entra en nulo. Un credito sin
 *    plazo entra sin plazo y el sistema dice «falta el plazo»; eso es una
 *    respuesta honesta. Rellenarlo seria mentirle al que lo lea despues.
 *
 * 2. SE PUEDE CORRER DOS VECES. Antes de crear algo lo busca. Si el cliente
 *    ya existe lo reusa; si el credito ya existe lo salta entero. Asi, si
 *    falla a la mitad, se vuelve a correr y sigue donde iba.
 *
 * 3. EN SECO POR DEFECTO. Sin `--de-verdad` no escribe nada: imprime lo que
 *    haria y se va. La version que escribe hay que pedirla a proposito.
 *
 * Se corre desde la terminal del contenedor:
 *     npx tsx scripts/importar-creditos.ts              (en seco)
 *     npx tsx scripts/importar-creditos.ts --de-verdad  (escribe)
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "../src/db/client.js";
import { customers } from "../src/db/schema.js";
import {
  financings,
  installments,
  financingReceipts,
  financingApplications,
} from "../src/db/schema-financiamiento.js";
import { enElPeriodo, diaDe } from "../src/financiamiento/fechas.js";

type CuotaPagada = { vence: string; pago: string; montoCents: number };
type Credito = {
  codigo: string;
  cliente: string;
  telefono: string | null;
  credito: string;
  cuotaCents: number | null;
  seguroCents: number | null;
  periodicidad: "mensual" | "trimestral";
  plazo: number | null;
  primaCents: number | null;
  precioCents: number | null;
  tasaMilesimas: number | null;
  modo: "saldos" | "plano";
  moraCents: number | null;
  primeraCuota: string | null;
  nota: string;
  cuotasPagadas: CuotaPagada[];
};

const aquí = dirname(fileURLToPath(import.meta.url));
const datos = JSON.parse(readFileSync(join(aquí, "datos-carga.json"), "utf8")) as {
  creditos: Credito[];
};

const deVerdad = process.argv.includes("--de-verdad");
const plata = (c: number | null) => (c === null ? "—" : "$" + (c / 100).toFixed(2));

let clientesNuevos = 0;
let creditosNuevos = 0;
let creditosSaltados = 0;
let cuotasCreadas = 0;
let pagosCreados = 0;
const avisos: string[] = [];

/** El cliente, buscado por nombre exacto. Si no esta, se crea. */
async function clienteDe(c: Credito): Promise<string> {
  const [existe] = await db
    .select({ id: customers.id })
    .from(customers)
    .where(eq(customers.name, c.cliente))
    .limit(1);
  if (existe) return existe.id;

  clientesNuevos++;
  if (!deVerdad) return "nuevo-" + c.cliente;
  const [fila] = await db
    .insert(customers)
    .values({
      type: "person",
      stage: "customer",
      name: c.cliente,
      phone: c.telefono,
      notes: `Código ${c.codigo}. Importado del expediente de ML Motors.`,
    })
    .returning({ id: customers.id });
  return fila!.id;
}

/**
 * El calendario.
 *
 * Con plazo y primera cuota se arma entero, con la misma funcion que usa la
 * pantalla: la del ancla, para que un credito que paga el 30 no se corra al
 * 28 para siempre despues de febrero.
 *
 * Sin plazo pero con historial, se arman solo las cuotas que de verdad se
 * pagaron, con la fecha que dice el expediente. No se inventa el resto: el
 * plazo se agrega cuando aparezca el contrato.
 */
function calendarioDe(c: Credito): { number: number; dueDate: string | null }[] {
  if (c.plazo && c.primeraCuota) {
    const paso = c.periodicidad === "trimestral" ? 3 : 1;
    const ancla = diaDe(c.primeraCuota);
    return Array.from({ length: c.plazo }, (_, i) => ({
      number: i + 1,
      dueDate: enElPeriodo(c.primeraCuota!, i * paso, ancla),
    }));
  }
  if (c.cuotasPagadas.length) {
    return c.cuotasPagadas.map((p, i) => ({ number: i + 1, dueDate: p.vence }));
  }
  return [];
}

async function importar(c: Credito) {
  const customerId = await clienteDe(c);

  if (deVerdad) {
    const [ya] = await db
      .select({ id: financings.id })
      .from(financings)
      .where(
        and(
          eq(financings.customerId, customerId),
          eq(financings.label, c.credito),
          isNull(financings.deletedAt),
        ),
      )
      .limit(1);
    if (ya) {
      creditosSaltados++;
      console.log(`   ya estaba, se salta: ${c.cliente} · ${c.credito}`);
      return;
    }
  }

  const calendario = calendarioDe(c);
  creditosNuevos++;
  cuotasCreadas += calendario.length;
  pagosCreados += c.cuotasPagadas.length;

  console.log(`\n${c.codigo}  ${c.cliente} · ${c.credito}`);
  console.log(
    `   precio ${plata(c.precioCents)} · prima ${plata(c.primaCents)} · cuota ${plata(c.cuotaCents)}` +
      (c.seguroCents ? ` (${plata(c.seguroCents)} de seguro)` : ""),
  );
  console.log(
    `   ${c.plazo ?? "sin"} cuotas ${c.periodicidad} · tasa ${
      c.tasaMilesimas === null ? "—" : (c.tasaMilesimas / 10).toFixed(2) + "% " + c.modo
    } · primera ${c.primeraCuota ?? "—"}`,
  );
  console.log(`   calendario: ${calendario.length} cuotas · historial: ${c.cuotasPagadas.length} pagos`);

  if (!c.plazo) avisos.push(`${c.cliente} · ${c.credito}: sin plazo`);
  if (c.tasaMilesimas === null && c.cuotaCents) avisos.push(`${c.cliente} · ${c.credito}: sin tasa`);
  if (!calendario.length) avisos.push(`${c.cliente} · ${c.credito}: sin calendario`);

  if (!deVerdad) return;

  const [credito] = await db
    .insert(financings)
    .values({
      customerId,
      label: c.credito,
      priceCents: c.precioCents,
      downPaymentCents: c.primaCents,
      installmentCents: c.cuotaCents,
      insuranceCents: c.seguroCents,
      lateFeeCents: c.moraCents,
      periodicity: c.periodicidad,
      annualRateMilli: c.tasaMilesimas,
      termCount: c.plazo,
      rateMode: c.modo,
      creditorName: c.cliente,
      notes: `[${c.codigo}] ${c.nota}`,
    })
    .returning({ id: financings.id });
  const financingId = credito!.id;

  const filas = calendario.length
    ? await db
        .insert(installments)
        .values(
          calendario.map((q) => ({
            financingId,
            number: q.number,
            dueDate: q.dueDate,
            expectedCents: c.cuotaCents,
            insuranceCents: c.seguroCents,
          })),
        )
        .returning({ id: installments.id, number: installments.number })
    : [];
  const porNumero = new Map(filas.map((f) => [f.number, f.id]));

  // Un recibo por pago, aplicado a su cuota. Nada queda «a favor»: estos son
  // los creditos cuyo historial se pudo leer sin ambiguedad.
  for (const [i, p] of c.cuotasPagadas.entries()) {
    const installmentId = porNumero.get(i + 1);
    if (!installmentId) throw new Error(`falta la cuota ${i + 1} de ${c.credito}`);
    const [recibo] = await db
      .insert(financingReceipts)
      .values({
        customerId,
        paidOn: p.pago,
        amountCents: p.montoCents,
        notes: "Importado del expediente de ML Motors.",
      })
      .returning({ id: financingReceipts.id });
    await db.insert(financingApplications).values({
      receiptId: recibo!.id,
      financingId,
      installmentId,
      concept: "cuota",
      amountCents: p.montoCents,
    });
  }
}

console.log(
  deVerdad
    ? "ESCRIBIENDO EN LA BASE\n"
    : "EN SECO: no se escribe nada. Para escribir, --de-verdad\n",
);

for (const c of datos.creditos) await importar(c);

console.log("\n──────────────────────────────────────────");
console.log(`clientes nuevos:   ${clientesNuevos}`);
console.log(`créditos creados:  ${creditosNuevos}`);
console.log(`créditos saltados: ${creditosSaltados}`);
console.log(`cuotas creadas:    ${cuotasCreadas}`);
console.log(`pagos anotados:    ${pagosCreados}`);
if (avisos.length) {
  console.log(`\nlo que entra incompleto (${avisos.length}):`);
  for (const a of avisos) console.log("   · " + a);
}
console.log(
  deVerdad ? "\nListo." : "\nNo se escribió nada. Corré con --de-verdad para que entre.",
);
process.exit(0);
