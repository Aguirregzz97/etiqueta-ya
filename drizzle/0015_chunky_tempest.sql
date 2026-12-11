CREATE TABLE "print_adjustment" (
	"id" text PRIMARY KEY NOT NULL,
	"order_id" text NOT NULL,
	"position" integer NOT NULL,
	"version" integer NOT NULL,
	"offset_x_mm" double precision NOT NULL,
	"offset_y_mm" double precision NOT NULL,
	"bleed_mm" double precision NOT NULL,
	"note" text,
	"created_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "print_adjustment" ADD CONSTRAINT "print_adjustment_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "print_adjustment" ADD CONSTRAINT "print_adjustment_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "print_adjustment_line_version" ON "print_adjustment" USING btree ("order_id","position","version");