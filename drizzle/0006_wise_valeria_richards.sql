CREATE TABLE "settings_version" (
	"id" serial PRIMARY KEY NOT NULL,
	"data" jsonb NOT NULL,
	"base_version" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	"restored_from" integer,
	CONSTRAINT "settings_version_base_version_unique" UNIQUE("base_version")
);
--> statement-breakpoint
ALTER TABLE "settings_version" ADD CONSTRAINT "settings_version_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;