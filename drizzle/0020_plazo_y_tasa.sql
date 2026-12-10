-- El plazo y la forma de cobrar el interés, que hasta hoy no se guardaban.
--
-- Faltaban dos datos del contrato y por eso el sistema no podía contestar las
-- dos preguntas que de verdad le hace el negocio: cuándo termina de pagar este
-- cliente, y cuánto debe si quiere liquidar hoy.
--
-- 1. `term_count` es CUÁNTAS CUOTAS son, no cuántos meses. En un crédito
--    trimestral de un año son 4, no 12. Se cuenta en cuotas porque así está
--    escrito el contrato y así lo dice el cliente: «me faltan doce».
--
--    Sin este dato el sistema deducía el plazo de cuántas filas había en el
--    calendario. Un crédito de 36 cuotas al que alguien le generó 108 quedaba
--    siendo, para el sistema, un crédito de 108: nadie podía avisar del error
--    porque no había contra qué comparar.
--
-- 2. `rate_mode` dice cómo se calculó la cuota. Hay contratos de las dos
--    clases y la diferencia no es menor:
--
--    - «saldos»: el interés se cobra cada período sobre lo que todavía se
--      debe. Es la cuota fija de toda la vida. Grillo —$23,815 al 10% en 60
--      cuotas— da $506.00, que es exactamente lo que dice su contrato.
--    - «plano»: el interés se calcula una sola vez sobre el capital completo y
--      se reparte entre todas las cuotas. Héctor —$22,000 al 8% en 48— da
--      $605.00 contra los $606.91 que se le cobran.
--
--    El mismo 8% da $537.08 sobre saldos y $605.00 plano: en las 48 cuotas,
--    $3,351 de diferencia. Guardar cuál de las dos es evita que un día alguien
--    le prometa a un cliente un saldo de liquidación que no corresponde.
--
--    Queda en «saldos» por defecto porque es lo que usan los contratos nuevos.
--
-- Nada de esto cambia un solo número de lo que ya está cargado: son dos
-- columnas nuevas, vacías, que el sistema pide cuando el usuario las llene.

CREATE TYPE "public"."financing_rate_mode" AS ENUM('saldos', 'plano');--> statement-breakpoint

ALTER TABLE "financings" ADD COLUMN IF NOT EXISTS "term_count" integer;--> statement-breakpoint
ALTER TABLE "financings" ADD COLUMN IF NOT EXISTS "rate_mode" "financing_rate_mode" DEFAULT 'saldos' NOT NULL;
