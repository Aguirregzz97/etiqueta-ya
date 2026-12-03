CREATE TABLE "order_event" (
	"id" text PRIMARY KEY NOT NULL,
	"order_id" text NOT NULL,
	"kind" text NOT NULL,
	"stage" text NOT NULL,
	"from_stage" text,
	"by_user_id" text,
	"email_sent_at" timestamp,
	"email_error" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "order_event_kind_valid" CHECK ("order_event"."kind" in ('paid', 'advance', 'undo', 'refund')),
	CONSTRAINT "order_event_stage_valid" CHECK ("order_event"."stage" in ('new', 'in_production', 'ready', 'delivered', 'refunded'))
);
--> statement-breakpoint
ALTER TABLE "design_file" DROP CONSTRAINT "design_file_one_owner";--> statement-breakpoint
ALTER TABLE "design_file" DROP CONSTRAINT "design_file_owner_user_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "order" ADD COLUMN "stage" text DEFAULT 'new' NOT NULL;--> statement-breakpoint
ALTER TABLE "order_event" ADD CONSTRAINT "order_event_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_event" ADD CONSTRAINT "order_event_by_user_id_user_id_fk" FOREIGN KEY ("by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_event_order_id_idx" ON "order_event" USING btree ("order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "order_event_one_paid_idx" ON "order_event" USING btree ("order_id") WHERE "order_event"."kind" = 'paid';--> statement-breakpoint
ALTER TABLE "design_file" ADD CONSTRAINT "design_file_owner_user_id_user_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_stage_idx" ON "order" USING btree ("stage");--> statement-breakpoint
ALTER TABLE "design_file" ADD CONSTRAINT "design_file_not_two_owners" CHECK (not ("design_file"."owner_user_id" is not null and "design_file"."owner_guest_id" is not null));--> statement-breakpoint
ALTER TABLE "order" ADD CONSTRAINT "order_stage_valid" CHECK ("order"."stage" in ('new', 'in_production', 'ready', 'delivered', 'refunded'));