CREATE TABLE "billing_profile" (
	"user_id" text PRIMARY KEY NOT NULL,
	"rfc" text NOT NULL,
	"legal_name" text NOT NULL,
	"zip" text NOT NULL,
	"tax_system" text NOT NULL,
	"cfdi_use" text NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"facturapi_customer_id" text,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invoice" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"order_id" text,
	"month" text NOT NULL,
	"status" text NOT NULL,
	"facturapi_id" text,
	"uuid" text,
	"series" text,
	"folio_number" integer,
	"total_centavos" integer,
	"error" text,
	"cancellation_status" text,
	"emailed_at" timestamp,
	"email_error" text,
	"created_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"canceled_at" timestamp,
	CONSTRAINT "invoice_kind_valid" CHECK ("invoice"."kind" in ('order', 'global')),
	CONSTRAINT "invoice_status_valid" CHECK ("invoice"."status" in ('creating', 'valid', 'failed', 'canceled'))
);
--> statement-breakpoint
CREATE TABLE "invoice_order" (
	"invoice_id" text NOT NULL,
	"order_id" text NOT NULL,
	CONSTRAINT "invoice_order_invoice_id_order_id_pk" PRIMARY KEY("invoice_id","order_id")
);
--> statement-breakpoint
ALTER TABLE "order" ADD COLUMN "billing" jsonb;--> statement-breakpoint
ALTER TABLE "billing_profile" ADD CONSTRAINT "billing_profile_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_order" ADD CONSTRAINT "invoice_order_invoice_id_invoice_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoice"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_order" ADD CONSTRAINT "invoice_order_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "invoice_order_id_idx" ON "invoice" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "invoice_month_idx" ON "invoice" USING btree ("month");--> statement-breakpoint
CREATE UNIQUE INDEX "invoice_one_live_per_order" ON "invoice" USING btree ("order_id") WHERE "invoice"."kind" = 'order' and "invoice"."status" in ('creating', 'valid');--> statement-breakpoint
CREATE UNIQUE INDEX "invoice_one_live_global" ON "invoice" USING btree ("month") WHERE "invoice"."kind" = 'global' and "invoice"."status" in ('creating', 'valid');--> statement-breakpoint
CREATE INDEX "invoice_order_order_id_idx" ON "invoice_order" USING btree ("order_id");