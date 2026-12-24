CREATE TABLE "recipe" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"person_id" uuid,
	"note" text DEFAULT '' NOT NULL,
	"serves" text DEFAULT '' NOT NULL,
	"ingredients" jsonb NOT NULL,
	"steps" jsonb NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "recipe_story" (
	"recipe_id" uuid NOT NULL,
	"story_id" uuid NOT NULL,
	"added_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recipe_story_recipe_id_story_id_pk" PRIMARY KEY("recipe_id","story_id")
);
--> statement-breakpoint
CREATE TABLE "recipe_version" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipe_id" uuid NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "recipe_version_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"title" text NOT NULL,
	"person_id" uuid,
	"note" text NOT NULL,
	"serves" text NOT NULL,
	"ingredients" jsonb NOT NULL,
	"steps" jsonb NOT NULL,
	"written_by" uuid,
	"written_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "comment" DROP CONSTRAINT "comment_one_home";--> statement-breakpoint
ALTER TABLE "photo" DROP CONSTRAINT "photo_one_home";--> statement-breakpoint
ALTER TABLE "recording" ALTER COLUMN "story_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "comment" ADD COLUMN "recipe_id" uuid;--> statement-breakpoint
ALTER TABLE "photo" ADD COLUMN "recipe_id" uuid;--> statement-breakpoint
ALTER TABLE "recording" ADD COLUMN "recipe_id" uuid;--> statement-breakpoint
ALTER TABLE "recipe" ADD CONSTRAINT "recipe_created_by_account_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."account"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe" ADD CONSTRAINT "recipe_updated_by_account_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."account"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_story" ADD CONSTRAINT "recipe_story_recipe_id_recipe_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipe"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_story" ADD CONSTRAINT "recipe_story_story_id_story_id_fk" FOREIGN KEY ("story_id") REFERENCES "public"."story"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_story" ADD CONSTRAINT "recipe_story_added_by_account_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."account"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_version" ADD CONSTRAINT "recipe_version_recipe_id_recipe_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipe"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_version" ADD CONSTRAINT "recipe_version_written_by_account_id_fk" FOREIGN KEY ("written_by") REFERENCES "public"."account"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recipe_story_story" ON "recipe_story" USING btree ("story_id");--> statement-breakpoint
CREATE INDEX "recipe_version_recipe_seq" ON "recipe_version" USING btree ("recipe_id","seq");--> statement-breakpoint
ALTER TABLE "comment" ADD CONSTRAINT "comment_recipe_id_recipe_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipe"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo" ADD CONSTRAINT "photo_recipe_id_recipe_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipe"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recording" ADD CONSTRAINT "recording_recipe_id_recipe_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipe"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "comment_recipe" ON "comment" USING btree ("recipe_id","created_at");--> statement-breakpoint
CREATE INDEX "photo_recipe_seq" ON "photo" USING btree ("recipe_id","seq");--> statement-breakpoint
CREATE INDEX "recording_recipe" ON "recording" USING btree ("recipe_id","created_at");--> statement-breakpoint
ALTER TABLE "comment" ADD CONSTRAINT "comment_one_home" CHECK (num_nonnulls("comment"."photo_id", "comment"."story_id", "comment"."recipe_id") = 1);--> statement-breakpoint
ALTER TABLE "photo" ADD CONSTRAINT "photo_one_home" CHECK (num_nonnulls("photo"."album_id", "photo"."story_id", "photo"."recipe_id") = 1);--> statement-breakpoint
ALTER TABLE "recording" ADD CONSTRAINT "recording_one_home" CHECK (("recording"."story_id" is null) <> ("recording"."recipe_id" is null));