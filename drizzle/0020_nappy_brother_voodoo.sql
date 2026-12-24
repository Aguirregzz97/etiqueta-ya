ALTER TABLE "design_file" ADD COLUMN "ip_hash" text;--> statement-breakpoint
CREATE INDEX "design_file_ip_hash_created_at_idx" ON "design_file" USING btree ("ip_hash","created_at");