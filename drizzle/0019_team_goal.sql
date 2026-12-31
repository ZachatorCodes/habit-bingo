CREATE TABLE "group_goal" (
	"group_id" text NOT NULL,
	"month" text NOT NULL,
	"goal" integer NOT NULL,
	"reached_at" timestamp with time zone,
	CONSTRAINT "group_goal_group_id_month_pk" PRIMARY KEY("group_id","month")
);
--> statement-breakpoint
CREATE TABLE "group_goal_leaver" (
	"group_id" text NOT NULL,
	"user_id" text NOT NULL,
	"month" text NOT NULL,
	"added" integer NOT NULL,
	"left_on" text NOT NULL,
	CONSTRAINT "group_goal_leaver_group_id_user_id_month_pk" PRIMARY KEY("group_id","user_id","month")
);
--> statement-breakpoint
ALTER TABLE "feed_event" DROP CONSTRAINT "feed_event_type_check";--> statement-breakpoint
ALTER TABLE "feed_event" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "feed_event" ALTER COLUMN "card_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "feed_event" ADD COLUMN "group_id" text;--> statement-breakpoint
ALTER TABLE "group_goal" ADD CONSTRAINT "group_goal_group_id_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_goal_leaver" ADD CONSTRAINT "group_goal_leaver_group_id_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_goal_leaver" ADD CONSTRAINT "group_goal_leaver_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_event" ADD CONSTRAINT "feed_event_group_id_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_event" ADD CONSTRAINT "feed_event_group_id_key_unique" UNIQUE("group_id","key");--> statement-breakpoint
ALTER TABLE "feed_event" ADD CONSTRAINT "feed_event_owner_check" CHECK (("feed_event"."group_id" is null and "feed_event"."user_id" is not null and "feed_event"."card_id" is not null) or ("feed_event"."group_id" is not null and "feed_event"."user_id" is null and "feed_event"."card_id" is null));--> statement-breakpoint
ALTER TABLE "feed_event" ADD CONSTRAINT "feed_event_type_check" CHECK ("feed_event"."type" in ('cardStarted', 'squareComplete', 'bingo', 'sixtyPercent', 'blackout', 'checkIn', 'teamGoal'));