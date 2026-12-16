/**
 * Pruebas del resumen de un credito, contra el caso que destapo el error.
 *
 * El 11 de diciembre de 2026, el credito del Vehiculo FAW de Jose Adilio
 * Palacios mostraba «le falta en total $21,883.48» y «si liquida hoy
 * $22,505.53». Liquidar salia MAS CARO que seguir pagando cinco años, que no
 * puede ser: el que salda hoy se ahorra los intereses que no va a usar.
 *
 * La causa era que «le falta» restaba los pagos del capital como si cada
 * centavo fuera abono. De una cuota de $482.88 al 8%, el primer mes solo
 * $324.11 bajan el capital; el resto son intereses.
 *
 * Se corre con: npx tsx src/financiamiento/cuentas.prueba.ts
 */

import { resumenDeCredito } from "./cuentas.js";
import { saldoDeCapital } from "./amortizacion.js";

let fallas = 0;
function comprobar(que: string, dio: unknown, esperado: unknown) {
  const ok = dio === esperado;
  if (!ok) fallas++;
  console.log(`${ok ? "ok  " : "FALLA"} ${que}${ok ? "" : `  → dio ${dio}, se esperaba ${esperado}`}`);
}
function comprobarQue(que: string, condicion: boolean, detalle = "") {
  if (!condicion) fallas++;
  console.log(`${condicion ? "ok  " : "FALLA"} ${que}${condicion ? "" : `  → ${detalle}`}`);
}

// --- El contrato real -----------------------------------------------------
// Vehiculo FAW 2026: $28,815 con IVA, prima $5,000, 60 cuotas de $567.88
// ($482.88 de financiamiento + $85.00 de seguro) al 8% sobre saldos, el 27 de
// cada mes desde el 27 de agosto de 2026.

const HOY = "2026-12-11";
const CUOTA = 56_788;
const SEGURO = 8_500;

const credito = {
  id: "faw",
  priceCents: 2_881_500,
  downPaymentCents: 500_000,
  installmentCents: CUOTA,
  insuranceCents: SEGURO,
  lateFeeCents: 5_000,
  periodicity: "mensual",
  annualRateMilli: 80,
  termCount: 60,
  rateMode: "saldos",
} as never;

/** El calendario completo: 60 cuotas, el 27 de cada mes. */
function calendario() {
  const filas: never[] = [];
  for (let n = 1; n <= 60; n++) {
    const indice = 2026 * 12 + 7 + (n - 1); // agosto de 2026 = mes 7
    const anio = Math.floor(indice / 12);
    const mes = (indice % 12) + 1;
    filas.push({
      id: "c" + n,
      number: n,
      dueDate: `${anio}-${String(mes).padStart(2, "0")}-27`,
      expectedCents: CUOTA,
      insuranceCents: SEGURO,
      lateFeeCents: null,
      status: "pendiente",
      note: null,
    } as never);
  }
  return filas;
}

/** Los cuatro giros que mandaron desde Allendale: cuotas 1 a 4, completas. */
function pagosDeLasPrimeras(cuantas: number) {
  const apps: never[] = [];
  for (let n = 1; n <= cuantas; n++) {
    apps.push({ id: "a" + n, installmentId: "c" + n, concept: "cuota", amountCents: CUOTA } as never);
  }
  return apps;
}

const r = resumenDeCredito(credito, calendario(), pagosDeLasPrimeras(4), HOY);

comprobar("Entrego las 4 cuotas completas", r.entregadoCents, 4 * CUOTA);
comprobar("Lleva 4 cuotas cubiertas", r.cuotasPagadas, 4);
comprobar("Del plazo de 60, le faltan 56", r.cuotasQueFaltan, 56);
comprobar("Al dia: la cuota 5 vence el 27 de diciembre", r.estado, "al-dia");
comprobar("No debe nada hoy", r.debeHoyCents, 0);

// El numero que estaba mal. Ahora es la suma de las 56 cuotas que faltan.
comprobar("Le falta entregar 56 cuotas de $567.88", r.faltaTotalCents, 56 * CUOTA);

// Y la invariante que nunca se puede romper.
const liquidar = saldoDeCapital(
  { capitalCents: 2_381_500, annualRateMilli: 80, plazo: 60, periodicidad: "mensual", modo: "saldos" },
  4,
)!;
comprobar("Liquidar hoy son $22,505.53 de capital", liquidar, 2_250_553);
comprobarQue(
  "Liquidar hoy SIEMPRE cuesta menos que pagar lo que falta",
  r.faltaTotalCents !== null && liquidar < r.faltaTotalCents,
  `liquidar ${liquidar} contra falta ${r.faltaTotalCents}`,
);

// --- Casos de borde -------------------------------------------------------

const sinNada = resumenDeCredito(credito, [], [], HOY);
comprobar("Sin calendario no se inventa un total: dice null, no cero", sinNada.faltaTotalCents, null);

const sinPagar = resumenDeCredito(credito, calendario(), [], HOY);
comprobar("Sin pagar nada, le falta el plan entero", sinPagar.faltaTotalCents, 60 * CUOTA);
comprobarQue(
  "Sin pagar nada ya esta en mora: cuatro cuotas vencidas",
  sinPagar.estado === "mora" && sinPagar.cuotasVencidas === 4,
  `estado ${sinPagar.estado}, vencidas ${sinPagar.cuotasVencidas}`,
);

const todoPago = resumenDeCredito(credito, calendario(), pagosDeLasPrimeras(60), HOY);
comprobar("Pagadas las 60, no le falta nada", todoPago.faltaTotalCents, 0);

/**
 * El caso que destapo la importacion de la cartera vieja: catorce creditos no
 * traen el plazo en el expediente. Si solo se arman las cuotas que ya se
 * pagaron, sumar lo que falta da cero, y la pantalla decia «al dia, no debe
 * nada» de clientes que deben miles.
 */
const soloLasPagadas = calendario().slice(0, 14);
const parcial = resumenDeCredito(credito, soloLasPagadas, pagosDeLasPrimeras(14), HOY);
comprobar("Calendario corto contra el plazo: no se sabe cuanto falta", parcial.faltaTotalCents, null);
comprobar("Pero las 14 cuotas pagadas si se cuentan", parcial.cuotasPagadas, 14);

const sinPlazo = { ...(credito as object), termCount: null } as never;
const nadieSabe = resumenDeCredito(sinPlazo, soloLasPagadas, pagosDeLasPrimeras(14), HOY);
comprobar("Sin plazo tampoco se inventa un total", nadieSabe.faltaTotalCents, null);

// --- La amortizacion que va a la pantalla ----------------------------------

comprobar("La tabla trae una fila por cuota del plazo", r.amortizacion.length, 60);
comprobarQue(
  "Las filas estan numeradas 1..60, en orden",
  r.amortizacion.every((f, i) => f.numero === i + 1),
  "numeracion fuera de orden",
);
comprobarQue(
  "Cada fila suma la cuota de financiamiento, sin el seguro",
  r.amortizacion.every((f) => Math.abs(f.interesCents + f.capitalCents - (CUOTA - SEGURO)) <= 100),
  "alguna fila no da $482.88",
);
comprobar(
  "El capital de todas las filas suma el capital financiado",
  r.amortizacion.reduce((t, f) => t + f.capitalCents, 0),
  2_381_500,
);
comprobarQue(
  "El saldo de cada fila coincide con «si liquida hoy» tras esas cuotas",
  r.amortizacion.every(
    (f) =>
      f.saldoCents ===
      saldoDeCapital(
        { capitalCents: 2_381_500, annualRateMilli: 80, plazo: 60, periodicidad: "mensual", modo: "saldos" },
        f.numero,
      ),
  ),
  "la tabla y el saldo de liquidacion no dicen lo mismo",
);
comprobar("Despues de la ultima no queda saldo", r.amortizacion[59]!.saldoCents, 0);

const sinPlan = resumenDeCredito(
  { ...(credito as object), annualRateMilli: null } as never,
  calendario(),
  pagosDeLasPrimeras(4),
  HOY,
);
comprobar("Sin tasa no hay tabla que mostrar, y no se inventa", sinPlan.amortizacion.length, 0);

console.log(fallas === 0 ? "\nTodo bien." : `\n${fallas} fallas.`);
if (fallas > 0) process.exit(1);
