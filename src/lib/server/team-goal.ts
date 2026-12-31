// A group's shared monthly goal (M19): counted from the check-ins cards already store.
import { and, count, eq, inArray, isNotNull, isNull, notExists, sql } from 'drizzle-orm';
import { backfillMonths } from '#lib/game/backfill.ts';
import { addDays, daysLeftInMonth, monthOf } from '#lib/game/calendar.ts';
import { countsFrom, goalFrom, starterShare } from '#lib/game/team-goal.ts';
import type { TeamGoal } from '#lib/game/types.ts';
import { localDate } from '#lib/server/clock.ts';
import type { Db } from '#lib/server/db/client.ts';
import {
	card,
	cardSquare,
	checkIn,
	feedEvent,
	group,
	groupGoal,
	groupGoalLeaver,
	groupMember,
	user
} from '#lib/server/db/schema.ts';
import { log } from '#lib/server/log.ts';

type Person = { id: string; timezone: string };
/** `joined` is the member's own date. */
type Member = { userId: string; joined: string; timezone: string };

const goalOf = (groupId: string, month: string) =>
	and(eq(groupGoal.groupId, groupId), eq(groupGoal.month, month));

async function listJoined(db: Db, groupId: string): Promise<Member[]> {
	const rows = await db
		.select({
			userId: groupMember.userId,
			joinedAt: groupMember.joinedAt,
			timezone: user.timezone
		})
		.from(groupMember)
		.innerJoin(user, eq(user.id, groupMember.userId))
		.where(eq(groupMember.groupId, groupId));
	return rows.map(({ userId, joinedAt, timezone }) => {
		const zone = timezone ?? 'UTC';
		return { userId, joined: localDate(joinedAt, zone), timezone: zone };
	});
}

/** How many habits each person did on each day of a month. A slip on a limit is not a habit done. */
function habitDays(db: Db, userIds: string[], month: string) {
	return db
		.select({ userId: card.userId, date: checkIn.date, done: count() })
		.from(checkIn)
		.innerJoin(cardSquare, eq(cardSquare.id, checkIn.squareId))
		.innerJoin(card, eq(card.id, cardSquare.cardId))
		.where(
			and(inArray(card.userId, userIds), eq(card.month, month), eq(cardSquare.direction, 'atLeast'))
		)
		.groupBy(card.userId, checkIn.date);
}

/** What each person added to the group's month, people who left included. */
async function partsOf(
	db: Db,
	groupId: string,
	members: Member[],
	month: string
): Promise<Map<string, number>> {
	const [left, days] = await Promise.all([
		db
			.select()
			.from(groupGoalLeaver)
			.where(and(eq(groupGoalLeaver.groupId, groupId), eq(groupGoalLeaver.month, month))),
		habitDays(
			db,
			members.map((m) => m.userId),
			month
		)
	]);
	const parts = new Map(left.map((l) => [l.userId, l.added]));
	const from = new Map(
		members.map((m) => [
			m.userId,
			countsFrom(m.joined, left.find((l) => l.userId === m.userId)?.leftOn ?? null)
		])
	);
	for (const { userId, date, done } of days)
		if (date >= from.get(userId)!) parts.set(userId, (parts.get(userId) ?? 0) + done);
	return parts;
}

/**
 * The month's goal, set now if this is the first time it is needed. It is then fixed, except in the
 * month the group was created, when it grows as people join.
 */
async function settleGoal(
	db: Db,
	groupId: string,
	members: Member[],
	month: string
): Promise<{ goal: number; reachedAt: Date | null }> {
	const read = async () =>
		(
			await db
				.select({ goal: groupGoal.goal, reachedAt: groupGoal.reachedAt })
				.from(groupGoal)
				.where(goalOf(groupId, month))
		)[0];
	const [saved, [made]] = await Promise.all([
		read(),
		// The creator's date decides, so every viewer agrees on which month was the first.
		db
			.select({ at: group.createdAt, timezone: user.timezone })
			.from(group)
			.leftJoin(user, eq(user.id, group.createdBy))
			.where(eq(group.id, groupId))
	]);
	if (monthOf(localDate(made.at, made.timezone ?? 'UTC')) >= month) {
		const goal = members.reduce((sum, m) => sum + starterShare(month, m.joined), 0);
		if (saved && (saved.reachedAt || saved.goal >= goal)) return saved;
		await db
			.insert(groupGoal)
			.values({ groupId, month, goal })
			.onConflictDoUpdate({
				target: [groupGoal.groupId, groupGoal.month],
				set: { goal: sql`greatest(${groupGoal.goal}, excluded.goal)` },
				setWhere: isNull(groupGoal.reachedAt)
			});
		return read();
	}
	if (saved) return saved;
	const lastMonth = await habitDays(
		db,
		members.map((m) => m.userId),
		monthOf(addDays(`${month}-01`, -1))
	);
	const goal = goalFrom(
		lastMonth.reduce((sum, d) => sum + d.done, 0),
		members.length
	);
	await db.insert(groupGoal).values({ groupId, month, goal }).onConflictDoNothing();
	return read();
}

const sum = (parts: Map<string, number>) => [...parts.values()].reduce((all, n) => all + n, 0);

/** Marks the goal reached and posts it to the group's feed, once however many people get here. */
async function reach(db: Db, groupId: string, month: string, now: Date): Promise<void> {
	await db.transaction(async (tx) => {
		const marked = await tx
			.update(groupGoal)
			.set({ reachedAt: now })
			.where(and(goalOf(groupId, month), isNull(groupGoal.reachedAt)))
			.returning({ month: groupGoal.month });
		if (!marked.length) return;
		await tx.insert(feedEvent).values({
			id: crypto.randomUUID(),
			groupId,
			type: 'teamGoal',
			key: `goal:${month}`,
			payload: { month },
			createdAt: now
		});
	});
}

/** The group's goal for the viewer's month; null for a group of one, or someone not in it. */
export async function teamGoal(
	db: Db,
	viewer: Person,
	groupId: string,
	now: Date
): Promise<TeamGoal | null> {
	const members = await listJoined(db, groupId);
	if (members.length < 2 || !members.some((m) => m.userId === viewer.id)) return null;
	const today = localDate(now, viewer.timezone);
	const month = monthOf(today);
	const [{ goal, reachedAt }, parts] = await Promise.all([
		settleGoal(db, groupId, members, month),
		partsOf(db, groupId, members, month)
	]);
	const total = sum(parts);
	const reached = reachedAt !== null || total >= goal;
	// Usually the check-in that got there did this; here for one whose check failed.
	if (reached && !reachedAt) await reach(db, groupId, month, now);
	return {
		month,
		goal,
		total,
		yours: parts.get(viewer.id) ?? 0,
		daysLeft: daysLeftInMonth(today),
		reached
	};
}

const failed = (e: unknown) =>
	log({ level: 'error', source: 'team-goal', message: e instanceof Error ? e.message : String(e) });

/** Marks and posts an earlier month's goal if it is reached; never sets one. */
async function checkPast(db: Db, groupId: string, month: string, now: Date): Promise<void> {
	const [past] = await db
		.select({ goal: groupGoal.goal })
		.from(groupGoal)
		.where(and(goalOf(groupId, month), isNull(groupGoal.reachedAt)));
	if (!past) return;
	const parts = await partsOf(db, groupId, await listJoined(db, groupId), month);
	if (sum(parts) >= past.goal) await reach(db, groupId, month, now);
}

/**
 * `teamGoal`, or nothing when it fails: the rest of the group page still opens. On the 1st to 3rd it
 * also catches up on last month's, for a check-in whose own check failed.
 */
export async function goalOrNone(
	db: Db,
	viewer: Person,
	groupId: string,
	now: Date
): Promise<TeamGoal | null> {
	try {
		const goal = await teamGoal(db, viewer, groupId, now);
		for (const month of backfillMonths(localDate(now, viewer.timezone)))
			if (goal && month !== goal.month) await checkPast(db, groupId, month, now).catch(failed);
		return goal;
	} catch (e) {
		failed(e);
		return null;
	}
}

/**
 * After a check-in on a card for `month`: marks and posts each of the person's groups' goals that
 * is now reached. Never throws, so a check-in always counts as saved.
 */
export async function checkGoals(db: Db, person: Person, month: string, now: Date): Promise<void> {
	try {
		const open = await db
			.select({ groupId: groupMember.groupId })
			.from(groupMember)
			.where(
				and(
					eq(groupMember.userId, person.id),
					notExists(
						db
							.select({ one: sql`1` })
							.from(groupGoal)
							.where(
								and(
									eq(groupGoal.groupId, groupMember.groupId),
									eq(groupGoal.month, month),
									isNotNull(groupGoal.reachedAt)
								)
							)
					)
				)
			);
		const isCurrent = month === monthOf(localDate(now, person.timezone));
		for (const { groupId } of open) {
			// Reading the current month's goal sets it and marks it; a past one is only marked.
			const check = isCurrent
				? teamGoal(db, person, groupId, now)
				: checkPast(db, groupId, month, now);
			await check.catch(failed);
		}
	} catch (e) {
		failed(e);
	}
}

/**
 * Keeps what someone added to every month they could still log, so the group loses nothing when
 * they go. Call before taking them out of the group.
 */
export async function keepPart(tx: Db, groupId: string, userId: string, now: Date): Promise<void> {
	const member = (await listJoined(tx, groupId)).find((m) => m.userId === userId);
	if (!member) return;
	const leftOn = localDate(now, member.timezone);
	for (const month of backfillMonths(leftOn)) {
		const added = (await partsOf(tx, groupId, [member], month)).get(userId);
		if (!added) continue;
		await tx
			.insert(groupGoalLeaver)
			.values({ groupId, userId, month, added, leftOn })
			.onConflictDoUpdate({
				target: [groupGoalLeaver.groupId, groupGoalLeaver.userId, groupGoalLeaver.month],
				set: { added, leftOn }
			});
	}
}
