import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import type { Db } from '#lib/server/db/client.ts';
import {
	card,
	cardSquare,
	checkIn,
	feedEvent,
	group,
	groupGoal,
	groupMember,
	user
} from '#lib/server/db/schema.ts';
import { createTestDb } from '#lib/server/db/test-db.ts';
import { deleteAccount } from './auth/accounts.ts';
import { getMembership, createGroup, joinGroup, leaveGroup, removeMember } from './groups.ts';
import { checkGoals, goalOrNone, teamGoal } from './team-goal.ts';

let db: Db;
const day = (date: string) => new Date(`${date}T12:00:00Z`);
const NOW = day('2026-12-23');
const LONG_AGO = '2026-06-01';

async function makeUser(timezone = 'UTC') {
	const id = crypto.randomUUID();
	await db.insert(user).values({
		id,
		name: 'Someone',
		email: `${id}@users.invalid`,
		username: `u_${id.slice(0, 8)}`,
		displayUsername: `u_${id.slice(0, 8)}`,
		timezone,
		weekStartsOn: 'monday'
	});
	return { id, timezone };
}
type Person = Awaited<ReturnType<typeof makeUser>>;

/** A group from long ago unless told otherwise; `joined` gives anyone's later join date. */
async function makeGroup(people: Person[], joined: Record<string, string> = {}, made = LONG_AGO) {
	const id = crypto.randomUUID();
	await db.insert(group).values({ id, name: 'Crew', createdAt: day(made) });
	await db.insert(groupMember).values(
		people.map((p, i) => ({
			groupId: id,
			userId: p.id,
			role: i ? ('member' as const) : ('owner' as const),
			joinedAt: day(joined[p.id] ?? made)
		}))
	);
	return id;
}

/** Puts check-ins straight in the database; the month's card is made on first use. */
async function log(p: Person, date: string, habit = 'Run', count = 1) {
	const month = date.slice(0, 7);
	const id = `${p.id}:${month}`;
	const made = await db
		.insert(card)
		.values({
			id,
			userId: p.id,
			month,
			size: 3,
			startDate: `${month}-01`,
			editableUntil: day(`${month}-04`),
			weekStartsOn: 'monday',
			rewardBingo: 'a',
			rewardSixty: 'b',
			rewardBlackout: 'c'
		})
		.onConflictDoNothing()
		.returning();
	if (made.length)
		await db.insert(cardSquare).values(
			['Run', 'Read', 'Secret', 'Coffee'].map((name, position) => ({
				id: `${id}:${name}`,
				cardId: id,
				position,
				icon: 'bicycle',
				name,
				category: 'fitness',
				direction: name === 'Coffee' ? 'atMost' : 'atLeast',
				period: 'month',
				countMode: 'times',
				target: 20,
				isPrivate: name === 'Secret'
			}))
		);
	await db
		.insert(checkIn)
		.values({ id: crypto.randomUUID(), squareId: `${id}:${habit}`, date, count });
}

/** `n` days of running from the 1st. */
async function run(p: Person, month: string, n: number) {
	for (let i = 1; i <= n; i++) await log(p, `${month}-${String(i).padStart(2, '0')}`);
}

const goals = (groupId: string) =>
	db.select().from(groupGoal).where(eq(groupGoal.groupId, groupId));

let a: Person;
let b: Person;
let c: Person;

beforeEach(async () => {
	db = await createTestDb();
	[a, b, c] = [await makeUser(), await makeUser(), await makeUser()];
});

describe('the total', () => {
	it('counts each habit once a day, private ones too, and no slips', async () => {
		const g = await makeGroup([a, b]);
		await log(a, '2026-12-20', 'Run', 3);
		await log(a, '2026-12-20', 'Secret');
		await log(a, '2026-12-20', 'Coffee');
		expect(await teamGoal(db, a, g, NOW)).toMatchObject({ total: 2, yours: 2 });
	});

	it("adds everyone's and shows only the viewer's part", async () => {
		const g = await makeGroup([a, b]);
		await run(a, '2026-12', 3);
		await run(b, '2026-12', 2);
		expect(await teamGoal(db, a, g, NOW)).toEqual({
			month: '2026-12',
			goal: 20,
			total: 5,
			yours: 3,
			daysLeft: 9,
			reached: false
		});
		expect(await teamGoal(db, b, g, NOW)).toMatchObject({ total: 5, yours: 2 });
	});

	it('counts from the day someone joined', async () => {
		const g = await makeGroup([a, b], { [b.id]: '2026-12-10' });
		for (const date of ['2026-12-09', '2026-12-10', '2026-12-12']) await log(b, date);
		expect(await teamGoal(db, b, g, NOW)).toMatchObject({ total: 2, yours: 2 });
	});

	it('counts for both groups someone is in', async () => {
		const [g1, g2] = [await makeGroup([a, b]), await makeGroup([a, c])];
		await run(a, '2026-12', 2);
		expect(await teamGoal(db, a, g1, NOW)).toMatchObject({ total: 2 });
		expect(await teamGoal(db, a, g2, NOW)).toMatchObject({ total: 2 });
	});

	it("goes by each person's own date and month", async () => {
		const kiri = await makeUser('Pacific/Kiritimati');
		const g = await makeGroup([a, kiri]);
		await log(a, '2026-10-31');
		await log(kiri, '2026-11-01');
		const at = new Date('2026-10-31T11:30:00Z');
		expect(await teamGoal(db, kiri, g, at)).toMatchObject({
			month: '2026-11',
			total: 1,
			yours: 1,
			daysLeft: 30
		});
		expect(await teamGoal(db, a, g, at)).toMatchObject({
			month: '2026-10',
			total: 1,
			yours: 1,
			daysLeft: 1
		});
	});
});

describe('the goal', () => {
	it('comes from last month and is kept', async () => {
		const g = await makeGroup([a, b]);
		await run(a, '2026-11', 15);
		await run(b, '2026-11', 6);
		// 21 and 10% more is 23.1.
		expect((await teamGoal(db, a, g, day('2026-12-01')))!.goal).toBe(30);
		await db
			.insert(groupMember)
			.values({ groupId: g, userId: c.id, role: 'member', joinedAt: day('2026-12-02') });
		await run(c, '2026-11', 28);
		expect((await teamGoal(db, a, g, NOW))!.goal).toBe(30);
		await leaveGroup(db, b.id, g, NOW);
		expect((await teamGoal(db, a, g, NOW))!.goal).toBe(30);
	});

	it('counts all of last month, even before someone joined', async () => {
		const g = await makeGroup([a, b], { [b.id]: '2026-12-10' });
		await run(b, '2026-11', 25);
		expect(await teamGoal(db, a, g, NOW)).toMatchObject({ goal: 30, total: 0 });
	});

	it('never goes under 10 each', async () => {
		const g = await makeGroup([a, b, c]);
		expect((await teamGoal(db, a, g, NOW))!.goal).toBe(30);
	});

	it('grows in the month the group is created', async () => {
		const at = day('2026-12-01');
		const made = await createGroup(db, a.id, { name: 'New', icon: 'rocket' }, at);
		if (!made.ok) throw new Error(made.message);
		const g = made.groupId;
		const { inviteCode } = (await getMembership(db, a.id, g, at))!;
		await run(a, '2026-11', 28);
		expect(await teamGoal(db, a, g, at)).toBeNull();
		await joinGroup(db, b.id, inviteCode, at);
		expect((await teamGoal(db, a, g, at))!.goal).toBe(20);
		await joinGroup(db, c.id, inviteCode, NOW);
		expect((await teamGoal(db, a, g, NOW))!.goal).toBe(23);
		await leaveGroup(db, b.id, g, NOW);
		expect((await teamGoal(db, a, g, NOW))!.goal).toBe(23);
	});

	it("goes by the creator's date for the first month, whoever looks", async () => {
		const la = await makeUser('America/Los_Angeles');
		for (const creator of [a, la]) {
			const g = await makeGroup([a, la]);
			// November in UTC, still October in Los Angeles.
			await db
				.update(group)
				.set({ createdAt: new Date('2026-11-01T02:00:00Z'), createdBy: creator.id })
				.where(eq(group.id, g));
			if (creator === a) for (const p of [a, la]) await run(p, '2026-10', 28);
			const seen = [];
			for (const viewer of [a, la]) {
				await db.delete(groupGoal);
				seen.push((await teamGoal(db, viewer, g, day('2026-11-05')))!.goal);
			}
			// Created in November: 10 each. Created in October: 56 check-ins and 10% more.
			expect(seen).toEqual(creator === a ? [20, 20] : [70, 70]);
		}
	});

	it('is not there for one person, or for a stranger', async () => {
		const [alone, others] = [await makeGroup([a]), await makeGroup([b, c])];
		expect(await teamGoal(db, a, alone, NOW)).toBeNull();
		expect(await teamGoal(db, a, others, NOW)).toBeNull();
		expect([...(await goals(alone)), ...(await goals(others))]).toEqual([]);
	});

	it('is set once when two people open the page together', async () => {
		const g = await makeGroup([a, b]);
		const seen = await Promise.all([teamGoal(db, a, g, NOW), teamGoal(db, b, g, NOW)]);
		expect(seen.map((s) => s!.goal)).toEqual([20, 20]);
		expect(await goals(g)).toHaveLength(1);
	});
});

describe('leaving', () => {
	it('keeps what someone added when they leave or are removed', async () => {
		const g = await makeGroup([a, b, c, await makeUser()]);
		await run(b, '2026-12', 3);
		await run(c, '2026-12', 2);
		await leaveGroup(db, b.id, g, NOW);
		expect(await removeMember(db, a.id, g, c.id, NOW)).toBe(true);
		expect(await teamGoal(db, a, g, NOW)).toMatchObject({ total: 5, yours: 0 });
	});

	it('counts nothing twice when they come back the same day', async () => {
		const made = await createGroup(db, a.id, { name: 'X', icon: 'rocket' }, day(LONG_AGO));
		if (!made.ok) throw new Error(made.message);
		const g = made.groupId;
		const code = (await getMembership(db, a.id, g, NOW))!.inviteCode;
		await joinGroup(db, b.id, code, day(LONG_AGO));
		await log(b, '2026-12-23', 'Run');
		await log(b, '2026-12-23', 'Read');
		for (let i = 0; i < 2; i++) {
			await leaveGroup(db, b.id, g, NOW);
			await joinGroup(db, b.id, code, NOW);
		}
		await log(b, '2026-12-24');
		expect(await teamGoal(db, b, g, day('2026-12-24'))).toMatchObject({
			total: 3,
			yours: 3
		});
	});

	it("takes a deleted account's check-ins out", async () => {
		const g = await makeGroup([a, b, c]);
		await run(a, '2026-12', 1);
		await run(b, '2026-12', 4);
		await deleteAccount(db, b.id, NOW);
		expect(await teamGoal(db, a, g, NOW)).toMatchObject({ total: 1 });
	});

	it("keeps last month's part when they leave on the 1st to 3rd", async () => {
		const g = await makeGroup([a, b, c]);
		await run(b, '2026-11', 4);
		await run(b, '2026-12', 1);
		await leaveGroup(db, b.id, g, day('2026-12-02'));
		const kept = await db.query.groupGoalLeaver.findMany();
		expect(kept.map((k) => [k.month, k.added]).toSorted()).toEqual([
			['2026-11', 4],
			['2026-12', 1]
		]);
	});
});

describe('reaching it', () => {
	const posts = () => db.select().from(feedEvent).where(eq(feedEvent.type, 'teamGoal'));

	/** Two people one check-in short of a goal of 20. */
	async function almost() {
		const g = await makeGroup([a, b]);
		await run(a, '2026-12', 19);
		await checkGoals(db, a, '2026-12', NOW);
		expect(await posts()).toEqual([]);
		return g;
	}

	it('posts once, as the group', async () => {
		const g = await almost();
		await log(b, '2026-12-23');
		await checkGoals(db, b, '2026-12', NOW);
		await log(b, '2026-12-23', 'Read');
		await checkGoals(db, b, '2026-12', NOW);
		expect(await posts()).toEqual([
			{
				id: expect.any(String),
				userId: null,
				cardId: null,
				groupId: g,
				type: 'teamGoal',
				key: 'goal:2026-12',
				payload: { month: '2026-12' },
				createdAt: NOW
			}
		]);
		expect(await teamGoal(db, a, g, NOW)).toMatchObject({ reached: true, total: 21 });
	});

	it('posts once when two people reach it together', async () => {
		await almost();
		await log(b, '2026-12-23');
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		await Promise.all([a, b].map((p) => checkGoals(db, p, '2026-12', NOW)));
		expect(await posts()).toHaveLength(1);
		expect(logged).not.toHaveBeenCalled();
		logged.mockRestore();
	});

	it('posts in each group that reached it', async () => {
		await makeGroup([a, b]);
		await makeGroup([a, c]);
		await run(a, '2026-12', 20);
		await checkGoals(db, a, '2026-12', NOW);
		expect(await posts()).toHaveLength(2);
	});

	it('stays reached after an undo', async () => {
		const g = await almost();
		await log(b, '2026-12-23');
		await checkGoals(db, b, '2026-12', NOW);
		await db.delete(checkIn).where(eq(checkIn.date, '2026-12-23'));
		expect(await teamGoal(db, a, g, NOW)).toMatchObject({ reached: true, total: 19, goal: 20 });
		expect(await posts()).toHaveLength(1);
	});

	it("lets late logging reach last month's goal, but never make or change one", async () => {
		const [g, late] = [await makeGroup([a, b]), day('2027-01-02')];
		await run(a, '2026-12', 25);
		await checkGoals(db, a, '2026-12', late);
		expect(await goals(g)).toEqual([]);
		await db.insert(groupGoal).values({ groupId: g, month: '2026-12', goal: 24 });
		await checkGoals(db, a, '2026-12', late);
		expect(await goals(g)).toEqual([{ groupId: g, month: '2026-12', goal: 24, reachedAt: late }]);
		expect((await posts()).map((p) => p.key)).toEqual(['goal:2026-12']);
	});

	it('catches up when the page is opened', async () => {
		const g = await almost();
		await log(b, '2026-12-23');
		expect(await teamGoal(db, a, g, NOW)).toMatchObject({ reached: true, total: 20 });
		expect(await posts()).toHaveLength(1);
	});

	it("catches up on last month's goal too, while that month is still open", async () => {
		const g = await makeGroup([a, b]);
		await db.insert(groupGoal).values({ groupId: g, month: '2026-11', goal: 2 });
		await run(a, '2026-11', 2);
		expect(await goalOrNone(db, a, g, day('2026-12-02'))).toMatchObject({ month: '2026-12' });
		expect((await posts()).map((p) => p.key)).toEqual(['goal:2026-11']);
	});

	it("checks the person's other groups when one fails", async () => {
		const [bad, good] = [await makeGroup([a, b]), await makeGroup([a, c])];
		await run(a, '2026-12', 20);
		// Setting this group's goal fails; the other group's is fine.
		await db.execute(
			sql.raw(`alter table group_goal add constraint broken check (group_id <> '${bad}')`)
		);
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		await checkGoals(db, a, '2026-12', NOW);
		expect(logged).toHaveBeenCalledOnce();
		logged.mockRestore();
		expect((await posts()).map((p) => p.groupId)).toEqual([good]);
	});

	it('logs a failure and carries on', async () => {
		const g = await makeGroup([a, b]);
		await db.execute(sql`drop table group_goal`);
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		await checkGoals(db, a, '2026-12', NOW);
		expect(await goalOrNone(db, a, g, NOW)).toBeNull();
		expect(logged).toHaveBeenCalledTimes(2);
		expect(logged).toHaveBeenLastCalledWith(expect.stringContaining('"source":"team-goal"'));
		logged.mockRestore();
	});
});
