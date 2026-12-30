// Friends on Today (M18): everyone who shares a group with you, and what they did on their own today.
import { and, asc, desc, eq, gte, inArray, ne, notExists, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { orderFriends } from '#lib/game/friends.ts';
import type { FriendDay, FriendFace } from '#lib/game/types.ts';
import { localDate, startOfLocalDay } from '#lib/server/clock.ts';
import type { Db } from '#lib/server/db/client.ts';
import { cardSquare, feedEvent, groupMember, user, userPhoto } from '#lib/server/db/schema.ts';
import { feedItems, feedRows } from '#lib/server/feed.ts';
import { log } from '#lib/server/log.ts';
import { photoUrl } from '#lib/server/photos.ts';

/** Check-ins on a limit are slips: they are never shown as something to cheer for. */
const notASlip = (db: Db) =>
	notExists(
		db
			.select({ one: sql`1` })
			.from(cardSquare)
			.where(
				and(
					eq(feedEvent.type, 'checkIn'),
					eq(cardSquare.id, sql`split_part(${feedEvent.key}, ':', 2)`),
					eq(cardSquare.direction, 'atMost')
				)
			)
	);

/** Everyone who shares a group with the viewer, once each, and whether they logged today. */
export async function friendsToday(db: Db, viewerId: string, now: Date): Promise<FriendFace[]> {
	const mine = alias(groupMember, 'mine');
	const people = await db
		.selectDistinct({
			userId: user.id,
			displayUsername: user.displayUsername,
			avatarIcon: user.avatarIcon,
			photo: userPhoto.version,
			timezone: user.timezone
		})
		.from(mine)
		.innerJoin(groupMember, eq(groupMember.groupId, mine.groupId))
		.innerJoin(user, eq(user.id, groupMember.userId))
		.leftJoin(userPhoto, eq(userPhoto.userId, user.id))
		.where(and(eq(mine.userId, viewerId), ne(user.id, viewerId)));
	if (people.length === 0) return [];

	const todays = new Map(people.map((p) => [p.userId, localDate(now, p.timezone)]));
	const starts = people.map((p) => startOfLocalDay(todays.get(p.userId)!, p.timezone).getTime());
	const posts = await db
		.select({
			userId: feedEvent.userId,
			date: sql<string>`${feedEvent.payload}->>'date'`,
			createdAt: feedEvent.createdAt
		})
		.from(feedEvent)
		.where(
			and(
				inArray(feedEvent.userId, [...todays.keys()]),
				gte(feedEvent.createdAt, new Date(Math.min(...starts))),
				eq(feedEvent.type, 'checkIn'),
				notASlip(db)
			)
		)
		.orderBy(asc(feedEvent.createdAt));
	// Oldest first, so the newest post for each friend's own date is the one kept.
	const logged = new Map(
		posts.filter((p) => p.date === todays.get(p.userId)).map((p) => [p.userId, p.createdAt])
	);
	return orderFriends(
		people.map((p) => ({
			userId: p.userId,
			name: p.displayUsername ?? 'Someone',
			avatarIcon: p.avatarIcon,
			photo: photoUrl(p.userId, p.photo),
			loggedAt: logged.get(p.userId) ?? null
		}))
	).map(({ loggedAt, ...face }) => ({ ...face, logged: loggedAt !== null }));
}

/** `friendsToday`, or no one when it fails: friends never keep a person from their own habits. */
export const friendsOrNone = (db: Db, viewerId: string, now: Date): Promise<FriendFace[]> =>
	friendsToday(db, viewerId, now).catch((e: unknown) => {
		log({ level: 'error', source: 'friends', message: e instanceof Error ? e.message : String(e) });
		return [];
	});

/** What a friend did on their own today, newest first; null for anyone sharing no group. */
export async function friendDay(
	db: Db,
	viewerId: string,
	friendId: string,
	now: Date
): Promise<FriendDay | null> {
	if (friendId === viewerId) return null;
	const mine = alias(groupMember, 'mine');
	const [friend] = await db
		.select({
			name: user.displayUsername,
			timezone: user.timezone,
			groupId: mine.groupId
		})
		.from(mine)
		.innerJoin(groupMember, eq(groupMember.groupId, mine.groupId))
		.innerJoin(user, eq(user.id, groupMember.userId))
		.where(and(eq(mine.userId, viewerId), eq(user.id, friendId)))
		.orderBy(asc(mine.joinedAt), asc(mine.groupId))
		.limit(1);
	if (!friend) return null;

	const today = localDate(now, friend.timezone);
	const rows = await feedRows(db)
		.where(
			and(
				eq(feedEvent.userId, friendId),
				gte(feedEvent.createdAt, startOfLocalDay(today, friend.timezone)),
				sql`(${feedEvent.type} <> 'checkIn' or ${feedEvent.payload}->>'date' = ${today})`,
				notASlip(db)
			)
		)
		.orderBy(desc(feedEvent.createdAt), desc(feedEvent.id));
	return {
		userId: friendId,
		name: friend.name ?? 'Someone',
		groupId: friend.groupId,
		items: await feedItems(db, viewerId, rows),
		now
	};
}
