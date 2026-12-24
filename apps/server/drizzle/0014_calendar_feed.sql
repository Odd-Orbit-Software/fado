ALTER TABLE "account" ADD COLUMN "calendar_token" text;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_calendar_token_unique" UNIQUE("calendar_token");