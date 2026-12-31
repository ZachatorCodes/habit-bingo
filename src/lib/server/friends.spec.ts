import { beforeEach, describe, expect, it, vi } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { CARD_SIZES } from '#lib/game/card-layout.ts';
import type { Db } from '#lib/server/db/client.ts';
import { feedEvent, group, groupMember, user } from '#lib/server/db/schema.ts';
import { createTestDb } from '#lib/server/db/test-db.ts';
import { startCard } from './cards.ts';
import { logCheckIn } from './check-ins.ts';
import { react } from './feed.ts';
import { friendDay, friendsOrNone, friendsToday, markActive } from './friends.ts';
import { createHabit } from './habits.ts';

let db: Db;
let me: string;
const NOW = new Date('2026-10-20T12:00:00Z');

async function makeUser(name: string | null, timezone = 'UTC'): Promise<string> {
	const id = crypto.randomUUID();
	await db.insert(user).values({
		id,
		name: 'Someone',
		email: `${id}@users.invalid`,
		username: `u_${id.slice(0, 8)}`,
		displayUsername: name,
		timezone,
		weekStartsOn: 'monday'
	});
	return id;
}

async function makeGroup(members: string[], joinedAt = NOW): Promise<string> {
	const id = crypto.randomUUID();
	await db.insert(group).values({ id, name: 'Crew' });
	await db
		.insert(groupMember)
		.values(members.map((userId) => ({ groupId: id, userId, role: 'member' as const, joinedAt })));
	return id;
}

/** A card with a private habit, a limit, and six plain ones; gives a way to log by habit name. */
async function withCard(userId: string, timezone = 'UTC') {
	const ids: string[] = [];
	for (const name of ['Run', 'Secret', 'Coffee', 'A', 'B', 'C', 'D', 'E']) {
		const made = await createHabit(db, userId, {
			icon: 'bicycle',
			name,
			category: 'fitness',
			direction: name === 'Coffee' ? 'atMost' : 'atLeast',
			period: name === 'Run' ? 'month' : 'day',
			countMode: 'times',
			target: 1,
			isPrivate: name === 'Secret'
		});
		if (!made.ok) throw new Error(made.message);
		ids.push(made.habit.id);
	}
	const layout: (string | null)[] = [...ids];
	layout.splice(CARD_SIZES[3].centerPosition, 0, null);
	const started = await startCard(
		db,
		{ id: userId, timezone, weekStartsOn: 'monday' },
		{
			size: 3,
			habitIds: ids,
			targets: {},
			rewards: { bingo: 'a', sixty: 'b', blackout: 'c' },
			layout
		},
		new Date('2026-10-05T12:00:00Z')
	);
	if (!started.ok) throw new Error(started.message);
	const squares = started.card.squares;
	return async (name: string, date: string, delta: 1 | -1 = 1, at = NOW) => {
		const square = squares.find((s) => !s.isCenter && s.name === name)!;
		const result = await logCheckIn(db, { id: userId, timezone }, square.id, date, delta, at);
		if (!result?.ok) throw new Error('not logged');
	};
}

/** Highlights are stamped with the real clock; put a person's where the test needs them. */
const stamp = (userId: string, type: 'squareComplete' | 'cardStarted', at: string) =>
	db
		.update(feedEvent)
		.set({ createdAt: new Date(at) })
		.where(and(eq(feedEvent.userId, userId), eq(feedEvent.type, type)));

beforeEach(async () => {
	db = await createTestDb();
	me = await makeUser('me');
});

describe('friendsToday', () => {
	it('gives each groupmate once, and never the viewer', async () => {
		const [ana, nameless, stranger] = [
			await makeUser('ana'),
			await makeUser(null),
			await makeUser('stranger')
		];
		await makeGroup([me, ana, nameless]);
		await makeGroup([me, ana]);
		await makeGroup([stranger]);
		expect(await friendsToday(db, me, NOW)).toEqual([
			{ userId: ana, name: 'ana', avatarIcon: expect.any(String), photo: null, logged: false },
			{
				userId: nameless,
				name: 'Someone',
				avatarIcon: expect.any(String),
				photo: null,
				logged: false
			}
		]);
	});

	it('is empty without groups', async () => {
		expect(await friendsToday(db, me, NOW)).toEqual([]);
	});

	it('gives the four most recently active friends, latest first', async () => {
		const ids: string[] = [];
		for (const name of ['a', 'b', 'c', 'd', 'e', 'f']) ids.push(await makeUser(name));
		await makeGroup([me, ...ids]);
		const names = async () => (await friendsToday(db, me, NOW)).map((f) => f.name);
		// No one has been active yet: by name.
		expect(await names()).toEqual(['a', 'b', 'c', 'd']);
		await markActive(db, ids[5], new Date('2026-10-01T00:00:00Z'));
		await markActive(db, ids[2], new Date('2026-10-20T00:00:00Z'));
		expect(await names()).toEqual(['c', 'f', 'a', 'b']);
		await markActive(db, ids[5], new Date('2026-10-20T00:00:01Z'));
		expect(await names()).toEqual(['f', 'c', 'a', 'b']);
	});

	it("goes by the friend's own date", async () => {
		// Already the 21st in Auckland.
		const zone = 'Pacific/Auckland';
		const [early, late] = [await makeUser('early', zone), await makeUser('late', zone)];
		await makeGroup([me, early, late]);
		await (
			await withCard(early, zone)
		)('A', '2026-10-21');
		await (
			await withCard(late, zone)
		)('A', '2026-10-20');
		const faces = await friendsToday(db, me, NOW);
		expect(faces.map((f) => [f.name, f.logged])).toEqual([
			['early', true],
			['late', false]
		]);
	});

	it('handles friends on different dates together', async () => {
		// Noon UTC on the 20th: the 21st in Auckland, 5 in the morning on the 20th in Los Angeles.
		const [east, west] = [
			await makeUser('east', 'Pacific/Auckland'),
			await makeUser('west', 'America/Los_Angeles')
		];
		await makeGroup([me, east, west]);
		const logEast = await withCard(east, 'Pacific/Auckland');
		const logWest = await withCard(west, 'America/Los_Angeles');
		await logWest('A', '2026-10-20', 1, new Date('2026-10-20T08:00:00Z'));
		await logEast('A', '2026-10-21', 1, new Date('2026-10-20T11:30:00Z'));
		const faces = async () => (await friendsToday(db, me, NOW)).map((f) => `${f.name} ${f.logged}`);
		expect(await faces()).toEqual(['east true', 'west true']);
		await logWest('B', '2026-10-20', 1, new Date('2026-10-20T11:45:00Z'));
		expect(await faces()).toEqual(['east true', 'west true']);
		// Each one's day follows their own date too.
		for (const [id, count] of [
			[east, 1],
			[west, 2]
		] as const) {
			const items = (await friendDay(db, me, id, NOW))!.items;
			expect(items.filter((i) => i.type === 'checkIn')).toHaveLength(count);
		}
		const later = new Date('2026-10-21T11:30:00Z');
		const old = (await friendDay(db, me, east, later))!.items;
		expect(old.filter((i) => i.type === 'checkIn')).toEqual([]);
	});

	it('gives no friends, and logs why, when they cannot be read', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		const broken = {
			selectDistinct: () => {
				throw new Error('database gone');
			}
		} as unknown as Db;
		expect(await friendsOrNone(broken, me, NOW)).toEqual([]);
		expect(logged).toHaveBeenCalledWith(expect.stringContaining('database gone'));
		logged.mockRestore();
	});

	it('counts only habits done today: not filled-in days, slips or undone check-ins', async () => {
		const ana = await makeUser('ana');
		await makeGroup([me, ana]);
		const log = await withCard(ana);
		const logged = async () => (await friendsToday(db, me, NOW))[0].logged;
		await log('A', '2026-10-19');
		await log('Coffee', '2026-10-20');
		expect(await logged()).toBe(false);
		await log('Secret', '2026-10-20');
		expect(await logged()).toBe(true);
		await log('Secret', '2026-10-20', -1);
		expect(await logged()).toBe(false);
	});
});

describe('friendDay', () => {
	it("lists the friend's day newest first, without slips, older news or private names", async () => {
		const ana = await makeUser('ana');
		const crew = await makeGroup([me, ana]);
		const log = await withCard(ana);
		await log('A', '2026-10-19');
		await log('Coffee', '2026-10-20');
		await log('Secret', '2026-10-20', 1, new Date('2026-10-20T09:00:00Z'));
		await log('Run', '2026-10-20', 1, new Date('2026-10-20T10:00:00Z'));
		await stamp(ana, 'squareComplete', '2026-10-20T10:00:01Z');
		await stamp(ana, 'cardStarted', '2026-10-19T23:59:59Z');
		const day = (await friendDay(db, me, ana, NOW))!;
		expect(day).toMatchObject({ userId: ana, name: 'ana', groupId: crew, now: NOW });
		expect(day.items.map((i) => [i.type, i.payload.name])).toEqual([
			['squareComplete', 'Run'],
			['checkIn', 'Run'],
			['checkIn', undefined]
		]);
		expect(day.items[2].payload).not.toHaveProperty('icon');
		expect(day.items[2].category).toBeNull();
	});

	it("carries the viewer's reaction", async () => {
		const ana = await makeUser('ana');
		await makeGroup([me, ana]);
		await (
			await withCard(ana)
		)('A', '2026-10-20');
		await stamp(ana, 'cardStarted', '2026-10-05T12:00:00Z');
		const [item] = (await friendDay(db, me, ana, NOW))!.items;
		await react(db, me, item.id, 'fire');
		expect((await friendDay(db, me, ana, NOW))!.items[0]).toMatchObject({
			mine: 'fire',
			reactions: { fire: 1 }
		});
	});

	it('links to the shared group the viewer joined first, while one is shared', async () => {
		const ana = await makeUser('ana');
		const newer = await makeGroup([me, ana], new Date('2026-10-10T00:00:00Z'));
		const older = await makeGroup([me, ana], new Date('2026-10-02T00:00:00Z'));
		await makeGroup([me], new Date('2026-10-01T00:00:00Z'));
		const groupId = async () => (await friendDay(db, me, ana, NOW))?.groupId;
		const leave = (id: string) =>
			db.delete(groupMember).where(and(eq(groupMember.groupId, id), eq(groupMember.userId, ana)));
		expect(await groupId()).toBe(older);
		await leave(older);
		expect(await groupId()).toBe(newer);
		await leave(newer);
		expect(await friendDay(db, me, ana, NOW)).toBeNull();
	});

	it('is nothing for a stranger, an unknown person or yourself', async () => {
		const stranger = await makeUser('stranger');
		await makeGroup([me]);
		for (const id of [stranger, 'nobody', me]) expect(await friendDay(db, me, id, NOW)).toBeNull();
	});
});
