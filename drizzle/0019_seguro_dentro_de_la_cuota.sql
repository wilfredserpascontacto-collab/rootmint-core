-- El seguro va DENTRO de la cuota, siempre. Decisión de David, 2 de diciembre
-- de 2026: «La cuota se meterá con seguro ya incorporado. El sistema no debe
-- distinguir si la cuota lleva seguro o no. Solo es el tema del dinero.»
--
-- Lo que cambia de significado: `insurance_cents` ya no es algo que se cobre
-- además de la cuota. Ahora es un DESGLOSE — de esta cuota, cuánto es seguro —
-- y `expected_cents` es siempre la cuota completa, tal como va en el contrato.
--
-- Por eso los dos arreglos de datos de abajo tienen que correr ANTES de borrar
-- la columna: después ya no habría forma de saber a qué créditos les faltaba
-- sumar el seguro.

-- 1. A los créditos que cobraban el seguro aparte, la cuota guardada le quedaba
--    corta: el cliente pagaba $1,506.26 pero la fila decía $1,366.26. Se le
--    suma el seguro para que la cuota diga lo que de verdad se cobra.
UPDATE "installments" AS i
SET "expected_cents" = i."expected_cents" + i."insurance_cents",
    "updated_at" = now()
FROM "financings" AS f
WHERE i."financing_id" = f."id"
  AND f."insurance_inside_installment" = false
  AND i."expected_cents" IS NOT NULL
  AND i."insurance_cents" IS NOT NULL
  AND i."insurance_cents" > 0;
--> statement-breakpoint

-- 2. Los pagos que se habían aplicado al concepto «seguro» ahora son cuota: es
--    la misma plata cubriendo la misma fila, solo que ya no se separa. Sin
--    esto, una cuota cobrada completa aparecería a medio pagar.
--
--    El valor 'seguro' se queda en el enum a propósito. Borrarlo de un tipo de
--    Postgres es caro y no hace falta: el sistema ya no lo produce, y si algún
--    día aparece una fila vieja con ese concepto, se sigue pudiendo leer.
UPDATE "financing_applications"
SET "concept" = 'cuota'
WHERE "concept" = 'seguro';
--> statement-breakpoint

-- 3. Y recién ahora, fuera la bandera.
ALTER TABLE "financings" DROP COLUMN IF EXISTS "insurance_inside_installment";
