ALTER TABLE "photo" ALTER COLUMN "album_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "photo" ADD COLUMN "story_id" uuid;--> statement-breakpoint
ALTER TABLE "photo" ADD CONSTRAINT "photo_story_id_story_id_fk" FOREIGN KEY ("story_id") REFERENCES "public"."story"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "photo_story_seq" ON "photo" USING btree ("story_id","seq");--> statement-breakpoint
ALTER TABLE "photo" ADD CONSTRAINT "photo_one_home" CHECK (("photo"."album_id" is null) <> ("photo"."story_id" is null));