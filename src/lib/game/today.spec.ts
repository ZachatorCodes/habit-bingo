import { describe, expect, it } from 'vitest';
import type { CardSpan } from './evaluate.ts';
import type { HabitRule } from './habit-rules.ts';
import { progressText } from './progress-text.ts';
import { nudgeSquares, todayRows, todaySection } from './today.ts';

const span: CardSpan = { startDate: '2026-10-01', weekStartsOn: 'monday' };
const counts = (entries: Record<string, number>) => new Map(Object.entries(entries));
const rule = (
	direction: HabitRule['direction'],
	period: HabitRule['period'],
	countMode: HabitRule['countMode'],
	target: number
): HabitRule => ({ direction, period, countMode, target });
const TODAY = '2026-10-20'; // Tuesday; its Monday week is Oct 19–25

describe('todaySection', () => {
	it('limits are slips and earn squares are anytime', () => {
		expect(todaySection(rule('atMost', 'day', 'times', 1), span, counts({}), TODAY)).toBe('slip');
		expect(todaySection(rule('atMost', 'month', 'days', 3), span, counts({}), TODAY)).toBe('slip');
		expect(todaySection(rule('atLeast', 'month', 'days', 4), span, counts({}), TODAY)).toBe(
			'anytime'
		);
	});

	it('day habits are to do until the day is met', () => {
		const water = rule('atLeast', 'day', 'times', 8);
		expect(todaySection(water, span, counts({ [TODAY]: 7 }), TODAY)).toBe('doToday');
		expect(todaySection(water, span, counts({ [TODAY]: 8 }), TODAY)).toBe('done');
		// An earlier day is judged on its own count.
		expect(todaySection(water, span, counts({ [TODAY]: 8 }), '2026-10-19')).toBe('doToday');
	});

	it('week habits are this week until the week is met', () => {
		const gym = rule('atLeast', 'week', 'days', 3);
		const two = counts({ '2026-10-19': 1, '2026-10-20': 1 });
		expect(todaySection(gym, span, two, TODAY)).toBe('thisWeek');
		expect(
			todaySection(gym, span, counts({ ...Object.fromEntries(two), '2026-10-21': 1 }), '2026-10-21')
		).toBe('done');
	});
});

describe('todayRows', () => {
	const walk = {
		id: 'sq-walk',
		isCenter: false as const,
		icon: 'person-simple-walk' as const,
		name: 'Walk',
		category: 'fitness' as const,
		...rule('atLeast', 'day', 'times', 2)
	};
	const read = {
		id: 'sq-read',
		isCenter: false as const,
		icon: 'book-open' as const,
		name: 'Read',
		category: 'learning' as const,
		...rule('atLeast', 'month', 'days', 4)
	};
	const card = { ...span, squares: [walk, { id: 'sq-free', isCenter: true as const }, read] };

	it('puts each habit square in its section with how it looks now, after a log and after an undo', () => {
		const checkIns = new Map([['sq-walk', counts({ [TODAY]: 1 })]]);
		const sections = todayRows(card, checkIns, TODAY, TODAY, 20);
		expect(sections.thisWeek).toEqual([]);
		expect(sections.doToday).toHaveLength(1);
		const row = sections.doToday[0];
		expect(row).toMatchObject({
			squareId: 'sq-walk',
			icon: 'person-simple-walk',
			name: 'Walk',
			category: 'fitness',
			count: 1
		});
		expect(row.text).toBe(progressText(walk, span, counts({ [TODAY]: 1 }), TODAY, TODAY));
		expect(row.ifLogged.count).toBe(2);
		expect(row.ifUndone?.count).toBe(0);
		expect(sections.anytime.map((r) => r.squareId)).toEqual(['sq-read']);
		expect(sections.anytime[0].ifUndone).toBeNull();
	});

	it('caps the logged count', () => {
		const checkIns = new Map([['sq-walk', counts({ [TODAY]: 20 })]]);
		expect(todayRows(card, checkIns, TODAY, TODAY, 20).done[0].ifLogged.count).toBe(20);
	});

	describe('how full a row is', () => {
		const water = { ...walk, id: 'sq-water', ...rule('atLeast', 'day', 'times', 8) };
		const rows = (
			square: typeof walk,
			entries: Record<string, number>,
			day: string,
			today: string
		) =>
			Object.values(
				todayRows(
					{ ...span, squares: [square] },
					new Map([[square.id, counts(entries)]]),
					day,
					today,
					20
				)
			).flat()[0];

		it('fills for the day being viewed, not for today', () => {
			const row = rows(water, { '2026-10-19': 3, [TODAY]: 8 }, '2026-10-19', TODAY);
			expect(row.progress).toBe(3 / 8);
		});

		it('fills for the week holding that day', () => {
			const gym = { ...walk, ...rule('atLeast', 'week', 'days', 3) };
			const row = rows(gym, { '2026-10-16': 1, '2026-10-18': 1 }, '2026-10-17', TODAY);
			expect(row.progress).toBe(2 / 3);
		});

		it('still fills when the habit is lost, so a log shows', () => {
			const row = rows(water, { '2026-10-01': 8, [TODAY]: 4 }, TODAY, TODAY);
			expect(row).toMatchObject({ state: 'lost', progress: 0.5 });
			expect(row.ifLogged.progress).toBe(5 / 8);
		});

		it('never fills a limit, even once its month is over', () => {
			const limit = { ...walk, ...rule('atMost', 'month', 'days', 3) };
			expect(rows(limit, { '2026-10-31': 1 }, '2026-10-31', '2026-11-01').progress).toBe(0);
		});
	});
});

describe('nudgeSquares', () => {
	it('pairs each card square with its board view and counts', () => {
		const walk = { id: 'sq-walk', isCenter: false as const, ...rule('atLeast', 'day', 'times', 2) };
		const free = { id: 'sq-free', isCenter: true as const };
		const walkCounts = counts({ [TODAY]: 1 });
		const board = [
			{ name: 'Walk', state: 'inProgress' as const, counting: false },
			{ name: 'Free', state: 'free' as const, counting: true }
		];
		expect(nudgeSquares([walk, free], board, new Map([['sq-walk', walkCounts]]))).toEqual([
			{
				id: 'sq-walk',
				name: 'Walk',
				state: 'inProgress',
				counting: false,
				rule: walk,
				counts: walkCounts
			},
			{ id: null, name: 'Free', state: 'free', counting: true, rule: null, counts: new Map() }
		]);
	});
});
