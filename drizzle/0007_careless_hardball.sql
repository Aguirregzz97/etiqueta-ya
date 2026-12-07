ALTER TABLE "order" ADD COLUMN "stripe_webhook_at" timestamp;--> statement-breakpoint
-- Until now only the webhook could mark an order paid.
UPDATE "order" SET "stripe_webhook_at" = "paid_at" WHERE "status" = 'paid';
