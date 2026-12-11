CREATE TABLE "order_shipment" (
	"id" text PRIMARY KEY NOT NULL,
	"order_id" text NOT NULL,
	"status" text NOT NULL,
	"carrier" text NOT NULL,
	"service" text NOT NULL,
	"tracking_number" text,
	"label_url" text,
	"track_url" text,
	"envia_shipment_id" integer,
	"cost_centavos" integer,
	"parcels" jsonb NOT NULL,
	"pickup" jsonb,
	"created_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"canceled_at" timestamp,
	"refunded_centavos" integer
);
--> statement-breakpoint
ALTER TABLE "order_shipment" ADD CONSTRAINT "order_shipment_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_shipment" ADD CONSTRAINT "order_shipment_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_shipment_order_id_idx" ON "order_shipment" USING btree ("order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "order_shipment_one_active" ON "order_shipment" USING btree ("order_id") WHERE "order_shipment"."status" <> 'canceled';