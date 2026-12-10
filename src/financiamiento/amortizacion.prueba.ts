/**
 * Pruebas de la aritmetica del credito, contra contratos de verdad.
 *
 * No son casos inventados: son los numeros que dicen los expedientes de ML
 * Motors. Si alguna de estas falla, el sistema le va a decir a un cliente algo
 * distinto de lo que firmo con el abogado.
 *
 * Se corre con: npx tsx src/financiamiento/amortizacion.prueba.ts
 */

import { cuotaDelPlan, saldoDeCapital, tablaDeAmortizacion, totalesDelPlan } from "./amortizacion.js";

let fallas = 0;
function comprobar(que: string, dio: unknown, esperado: unknown) {
  const ok = dio === esperado;
  if (!ok) fallas++;
  console.log(`${ok ? "ok  " : "FALLA"} ${que}${ok ? "" : `  → dio ${dio}, se esperaba ${esperado}`}`);
}

// --- Contratos reales -----------------------------------------------------

// Grillo: $23,815 al 10% anual en 60 cuotas. Su contrato dice $506.00.
comprobar(
  "Grillo, 10% sobre saldos en 60 cuotas = $506.00",
  cuotaDelPlan({ capitalCents: 2_381_500, annualRateMilli: 100, plazo: 60, periodicidad: "mensual", modo: "saldos" }),
  50_600,
);

// Jorge Alfredo: $29,000 al 6% en 36 cuotas. Su contrato dice $882.24.
comprobar(
  "Jorge Alfredo, 6% sobre saldos en 36 cuotas = $882.24",
  cuotaDelPlan({ capitalCents: 2_900_000, annualRateMilli: 60, plazo: 36, periodicidad: "mensual", modo: "saldos" }),
  88_224,
);

// Francisca: su hoja no dice la tasa, pero su cuota es $634.32 sobre $34,240
// en 72. Al 10% la formula la reproduce.
comprobar(
  "Francisca, 10% sobre saldos en 72 cuotas = $634.32",
  cuotaDelPlan({ capitalCents: 3_424_000, annualRateMilli: 100, plazo: 72, periodicidad: "mensual", modo: "saldos" }),
  63_432,
);

// Hector: su hoja dice 8% «sobre saldos» pero le cobran $606.91. Sobre saldos
// daria $537.08; con interes plano al 8%, $605.00. El contrato es plano.
comprobar(
  "Héctor, 8% sobre saldos en 48 cuotas = $537.08",
  cuotaDelPlan({ capitalCents: 2_200_000, annualRateMilli: 80, plazo: 48, periodicidad: "mensual", modo: "saldos" }),
  53_708,
);
comprobar(
  "Héctor, 8% PLANO en 48 cuotas = $605.00",
  cuotaDelPlan({ capitalCents: 2_200_000, annualRateMilli: 80, plazo: 48, periodicidad: "mensual", modo: "plano" }),
  60_500,
);

// --- Sin intereses --------------------------------------------------------

// «Compro en efectivo pero lo pago en tres partes»: $12,000 menos $3,000 de
// prima, en 3 cuotas, son $3,000 cada una. Sin tasa no hay nada que calcular.
comprobar(
  "Sin intereses: $9,000 en 3 cuotas = $3,000.00",
  cuotaDelPlan({ capitalCents: 900_000, annualRateMilli: 0, plazo: 3, periodicidad: "mensual", modo: "saldos" }),
  300_000,
);

// --- Trimestral -----------------------------------------------------------

// Un trimestre lleva tres meses de interes, no uno: la tasa del periodo es la
// anual entre 4. Si esto se calculara como mensual, la cuota saldria de menos.
{
  const trimestral = cuotaDelPlan({
    capitalCents: 1_000_000, annualRateMilli: 100, plazo: 4, periodicidad: "trimestral", modo: "saldos",
  });
  const comoSiFueraMensual = cuotaDelPlan({
    capitalCents: 1_000_000, annualRateMilli: 100, plazo: 4, periodicidad: "mensual", modo: "saldos",
  });
  comprobar("Trimestral cobra más interés que mensual por el mismo plazo", trimestral! > comoSiFueraMensual!, true);
}

// --- Lo que falta cuando falta un dato ------------------------------------

comprobar(
  "Sin plazo no hay cuota, y se dice (null, no cero)",
  cuotaDelPlan({ capitalCents: 2_200_000, annualRateMilli: 80, plazo: null, periodicidad: "mensual", modo: "saldos" }),
  null,
);
comprobar(
  "Sin tasa no hay cuota",
  cuotaDelPlan({ capitalCents: 2_200_000, annualRateMilli: null, plazo: 48, periodicidad: "mensual", modo: "saldos" }),
  null,
);

// --- La tabla cuadra ------------------------------------------------------

{
  const plan = { capitalCents: 2_381_500, annualRateMilli: 100, plazo: 60, periodicidad: "mensual" as const, modo: "saldos" as const };
  const tabla = tablaDeAmortizacion(plan);
  comprobar("La tabla trae una fila por cuota", tabla.length, 60);
  comprobar("El capital de todas las filas suma el capital financiado", tabla.reduce((t, f) => t + f.capitalCents, 0), 2_381_500);
  comprobar("Después de la última cuota no queda saldo", tabla[59]!.saldoCents, 0);
  comprobar("Antes de pagar nada se debe el capital entero", saldoDeCapital(plan, 0), 2_381_500);

  // El saldo de liquidación NO es sumar las cuotas que faltan: esas traen el
  // interés de los meses que el cliente ya no va a usar.
  const saldo30 = saldoDeCapital(plan, 30)!;
  const cuotasQueFaltan = 30 * 50_600;
  comprobar("Liquidar a mitad de plazo cuesta menos que pagar las cuotas que faltan", saldo30 < cuotasQueFaltan, true);
}

// --- El total y el interés ------------------------------------------------

{
  // Grillo: su hoja dice intereses totales $6,545.00 y total a recibir
  // $35,360 (prima $5,000 + 60 cuotas).
  const t = totalesDelPlan({ capitalCents: 2_381_500, annualRateMilli: 100, plazo: 60, periodicidad: "mensual", modo: "saldos" })!;
  const diferencia = Math.abs(t.interesCents - 654_500);
  comprobar("Grillo, los intereses dan $6,545 (±$1 de redondeo)", diferencia <= 100, true);
}

console.log(fallas === 0 ? "\nTodo bien." : `\n${fallas} prueba(s) fallaron.`);
if (fallas > 0) process.exit(1);
