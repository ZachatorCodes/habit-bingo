ALTER TABLE "user" ADD COLUMN "last_active_at" timestamp with time zone;--> statement-breakpoint
-- Start from what is known: the last time a sign-in was used or a habit was checked.
UPDATE "user" SET "last_active_at" = greatest(
	(SELECT max("updated_at") FROM "session" WHERE "user_id" = "user"."id"),
	(SELECT max("created_at") FROM "feed_event" WHERE "user_id" = "user"."id")
);
