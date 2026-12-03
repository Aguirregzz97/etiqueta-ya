CREATE TABLE "order" (
	"id" text PRIMARY KEY NOT NULL,
	"number" integer GENERATED ALWAYS AS IDENTITY (sequence name "order_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1001 CACHE 1),
	"status" text NOT NULL,
	"owner_user_id" text,
	"owner_guest_id" text,
	"email" text,
	"name" text,
	"phone" text,
	"total_centavos" integer NOT NULL,
	"currency" text DEFAULT 'mxn' NOT NULL,
	"fulfillment" text DEFAULT 'pickup' NOT NULL,
	"stripe_session_id" text,
	"stripe_payment_intent_id" text,
	"notified_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"paid_at" timestamp,
	CONSTRAINT "order_number_unique" UNIQUE("number"),
	CONSTRAINT "order_stripe_session_id_unique" UNIQUE("stripe_session_id"),
	CONSTRAINT "order_status_valid" CHECK ("order"."status" in ('pending', 'awaiting_payment', 'paid', 'canceled')),
	CONSTRAINT "order_not_two_owners" CHECK (not ("order"."owner_user_id" is not null and "order"."owner_guest_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "order_line" (
	"id" text PRIMARY KEY NOT NULL,
	"order_id" text NOT NULL,
	"position" integer NOT NULL,
	"cart_line_id" text NOT NULL,
	"kind" text NOT NULL,
	"config" jsonb NOT NULL,
	"title" text NOT NULL,
	"details" jsonb NOT NULL,
	"quantity" integer NOT NULL,
	"unit_centavos" integer NOT NULL,
	"design_file_id" text
);
--> statement-breakpoint
ALTER TABLE "order" ADD CONSTRAINT "order_owner_user_id_user_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_line" ADD CONSTRAINT "order_line_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_line" ADD CONSTRAINT "order_line_design_file_id_design_file_id_fk" FOREIGN KEY ("design_file_id") REFERENCES "public"."design_file"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_owner_user_id_idx" ON "order" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "order_owner_guest_id_idx" ON "order" USING btree ("owner_guest_id");--> statement-breakpoint
CREATE INDEX "order_status_idx" ON "order" USING btree ("status");--> statement-breakpoint
CREATE INDEX "order_line_order_id_idx" ON "order_line" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "order_line_design_file_id_idx" ON "order_line" USING btree ("design_file_id");