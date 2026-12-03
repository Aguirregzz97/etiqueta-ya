CREATE TABLE "design_file" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_user_id" text,
	"owner_guest_id" text,
	"pathname" text NOT NULL,
	"file_name" text NOT NULL,
	"format" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"width_px" integer,
	"height_px" integer,
	"thumbnail" text,
	"uploaded_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "design_file_pathname_unique" UNIQUE("pathname"),
	CONSTRAINT "design_file_one_owner" CHECK (("design_file"."owner_user_id" is null) <> ("design_file"."owner_guest_id" is null))
);
--> statement-breakpoint
ALTER TABLE "design_file" ADD CONSTRAINT "design_file_owner_user_id_user_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "design_file_owner_user_id_idx" ON "design_file" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "design_file_owner_guest_id_idx" ON "design_file" USING btree ("owner_guest_id");