-- Habits that are already private: hide them on existing cards, then take their names out of the feed.
UPDATE "card_square" s SET "is_private" = true
FROM "habit" h
WHERE s."habit_id" = h."id" AND h."is_private" AND NOT s."is_private";
--> statement-breakpoint
UPDATE "feed_event" e SET "payload" = (e."payload" - 'name' - 'icon') || '{"private": true}'::jsonb
FROM "card_square" s
WHERE s."card_id" = e."card_id" AND s."is_private"
	AND split_part(e."key", ':', 2) = s."id" AND e."payload" ? 'name';
