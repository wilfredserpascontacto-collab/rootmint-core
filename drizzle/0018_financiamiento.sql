CREATE TYPE "public"."financing_periodicity" AS ENUM('mensual', 'trimestral');--> statement-breakpoint
CREATE TYPE "public"."financing_status" AS ENUM('vigente', 'liquidado', 'anulado');--> statement-breakpoint
CREATE TYPE "public"."installment_status" AS ENUM('pendiente', 'pagada', 'diferida', 'condonada');--> statement-breakpoint
CREATE TYPE "public"."financing_payment_method" AS ENUM('transferencia', 'deposito', 'efectivo', 'cheque', 'otro');--> statement-breakpoint
CREATE TYPE "public"."financing_payment_concept" AS ENUM('cuota', 'mora', 'seguro', 'capital', 'favor');--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "financings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"label" text NOT NULL,
	"description" text,
	"price_cents" integer,
	"down_payment_cents" integer,
	"down_payment_at" date,
	"installment_cents" integer,
	"insurance_cents" integer,
	"insurance_inside_installment" boolean DEFAULT false NOT NULL,
	"late_fee_cents" integer,
	"grace_days" integer,
	"due_day_label" text,
	"periodicity" "financing_periodicity" DEFAULT 'mensual' NOT NULL,
	"annual_rate_milli" integer,
	"creditor_name" text,
	"status" "financing_status" DEFAULT 'vigente' NOT NULL,
	"notes" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "installments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"financing_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"due_date" date,
	"expected_cents" integer,
	"insurance_cents" integer,
	"late_fee_cents" integer,
	"status" "installment_status" DEFAULT 'pendiente' NOT NULL,
	"note" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "financing_receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"paid_on" date NOT NULL,
	"amount_cents" integer NOT NULL,
	"method" "financing_payment_method",
	"reference" text,
	"notes" text,
	"annulled_at" timestamp with time zone,
	"annulled_by" uuid,
	"annul_reason" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "financing_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"receipt_id" uuid NOT NULL,
	"financing_id" uuid,
	"installment_id" uuid,
	"concept" "financing_payment_concept" NOT NULL,
	"amount_cents" integer NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "financings" ADD CONSTRAINT "financings_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financings" ADD CONSTRAINT "financings_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "installments" ADD CONSTRAINT "installments_financing_id_financings_id_fk" FOREIGN KEY ("financing_id") REFERENCES "public"."financings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "installments" ADD CONSTRAINT "installments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financing_receipts" ADD CONSTRAINT "financing_receipts_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financing_receipts" ADD CONSTRAINT "financing_receipts_annulled_by_users_id_fk" FOREIGN KEY ("annulled_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financing_receipts" ADD CONSTRAINT "financing_receipts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financing_applications" ADD CONSTRAINT "financing_applications_receipt_id_financing_receipts_id_fk" FOREIGN KEY ("receipt_id") REFERENCES "public"."financing_receipts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financing_applications" ADD CONSTRAINT "financing_applications_financing_id_financings_id_fk" FOREIGN KEY ("financing_id") REFERENCES "public"."financings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financing_applications" ADD CONSTRAINT "financing_applications_installment_id_installments_id_fk" FOREIGN KEY ("installment_id") REFERENCES "public"."installments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financing_applications" ADD CONSTRAINT "financing_applications_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "financings_customer_idx" ON "financings" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "installments_financing_idx" ON "installments" USING btree ("financing_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "installments_due_idx" ON "installments" USING btree ("due_date");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "financing_receipts_customer_idx" ON "financing_receipts" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "financing_receipts_paid_idx" ON "financing_receipts" USING btree ("paid_on");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "financing_applications_receipt_idx" ON "financing_applications" USING btree ("receipt_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "financing_applications_installment_idx" ON "financing_applications" USING btree ("installment_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "financing_applications_financing_idx" ON "financing_applications" USING btree ("financing_id");
