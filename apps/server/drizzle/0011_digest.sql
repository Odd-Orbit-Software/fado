ALTER TABLE "account" ADD COLUMN "digest_mail" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "family" ADD COLUMN "digest_sent_at" timestamp with time zone;