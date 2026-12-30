import { describe, expect, it } from 'vitest';
import type { CardSpan } from './evaluate.ts';
import type { HabitRule } from './habit-rules.ts';
import { progressText } from './progress-text.ts';
import { nudgeSquares, todayRows } from './today.ts';

const span: CardSpan = { startDate: '2026-10-01', weekStartsOn: 'monday' };
const counts = (entries: Record<string, number>) => new Map(Object.entries(entries));
const rule = (
	direction: HabitRule['direction'],
	period: HabitRule['period'],
	countMode: HabitRule['countMode'],
	target: number
): HabitRule => ({ direction, period, countMode, target });
const TODAY = '2026-10-20'; // Tuesday; its Monday week is Oct 19–25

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
	const card = {
		...span,
		startDate: '2026-10-19',
		size: 3 as const,
		squares: [walk, { id: 'sq-free', isCenter: true as const }, read]
	};

	it('puts each habit square in its section with how it looks now, after a log and after an undo', () => {
		const checkIns = new Map([['sq-walk', counts({ [TODAY]: 1 })]]);
		const sections = todayRows(card, checkIns, TODAY, TODAY, 20, [false, true, false]);
		expect(sections.dueSoon).toEqual([]);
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
		expect(sections.more.map((r) => r.squareId)).toEqual(['sq-read']);
		expect(sections.more[0].ifUndone).toBeNull();
	});

	it('caps the logged count', () => {
		const checkIns = new Map([['sq-walk', counts({ [TODAY]: 20 })]]);
		expect(
			todayRows(card, checkIns, TODAY, TODAY, 20, [false, true, false]).done[0].ifLogged.count
		).toBe(20);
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
					{ ...span, size: 3, squares: [square] },
					new Map([[square.id, counts(entries)]]),
					day,
					today,
					20,
					[false]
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

describe('the order of rows', () => {
	const SAT = '2026-10-24';
	const habit = (name: string, habitRule: HabitRule) => ({
		id: name,
		isCenter: false as const,
		icon: 'drop',
		name,
		category: 'health' as const,
		...habitRule
	});
	const center = { id: 'center', isCenter: true as const };
	const gym = habit('Gym', rule('atLeast', 'week', 'days', 3));
	const water = habit('Water', rule('atLeast', 'day', 'times', 8));
	const steps = habit('Steps', rule('atLeast', 'week', 'times', 10));
	const read = habit('Read', rule('atLeast', 'month', 'days', 4));
	const biking = habit('Go biking', rule('atLeast', 'month', 'times', 1));
	const names = (rows: { name: string }[]) => rows.map((row) => row.name);
	const rows = (
		squares: Parameters<typeof todayRows>[0]['squares'],
		checkIns: Record<string, Record<string, number>>,
		day: string,
		today: string,
		counting = squares.map(() => false)
	) =>
		todayRows(
			{
				// From Monday Oct 19, so nothing is lost yet; earlier days need the whole month.
				...span,
				startDate: day < '2026-10-19' ? '2026-10-01' : '2026-10-19',
				size: 3,
				squares
			},
			new Map(Object.entries(checkIns).map(([id, entries]) => [id, counts(entries)])),
			day,
			today,
			20,
			counting
		);
	/** The habit in the top right corner, with the rest of the top row counting. */
	const corner = (square: typeof biking, entries: Record<string, number>, day = TODAY) => {
		const other = (id: string) => ({ ...read, id });
		const squares = [
			other('0'),
			other('1'),
			square,
			other('3'),
			center,
			...['5', '6', '7', '8'].map(other)
		];
		const top = squares.map((_, index) => index < 2);
		return Object.values(rows(squares, { [square.id]: entries }, day, day, top))
			.flat()
			.find((row) => row.squareId === square.id)!;
	};

	it('puts the fewest spare days first, then card order', () => {
		// Water is kept up, so it is due today rather than lost.
		const kept = {
			'2026-10-19': 8,
			'2026-10-20': 8,
			'2026-10-21': 8,
			'2026-10-22': 8,
			'2026-10-23': 8
		};
		const sections = rows([gym, water, steps], { Gym: { '2026-10-19': 1 }, Water: kept }, SAT, SAT);
		expect(names(sections.doToday)).toEqual(['Steps', 'Gym', 'Water']);
	});

	it('puts a habit that completes a bingo first and marks it', () => {
		const squares = [read, { ...read, id: 'r2', name: 'Draw' }, biking];
		const sections = rows(squares, {}, TODAY, TODAY, [true, true, false]);
		expect(sections.more.map(({ name, bingo }) => [name, bingo])).toEqual([
			['Go biking', true],
			['Read', false],
			['Draw', false]
		]);
	});

	it('does not promise a bingo that today cannot finish', () => {
		const twoDays = habit('Hike', rule('atLeast', 'month', 'days', 2));
		expect(corner(twoDays, { [TODAY]: 1 }).bingo).toBe(false);
		expect(corner(twoDays, { '2026-10-19': 1 }).bingo).toBe(true);
	});

	it('never promises a bingo for a weekly habit before the month ends', () => {
		const once = habit('Call', rule('atLeast', 'week', 'days', 1));
		expect(corner(once, {}).bingo).toBe(false);
	});

	it('gives each preview the words of the section it moves to', () => {
		const [row] = rows([gym], { Gym: { '2026-10-19': 1 } }, SAT, SAT).doToday;
		expect(row.text).toBe('2 more by Sunday, do it today');
		expect(row.ifLogged.text).toBe('1 more tomorrow');
	});

	it('lists daily, then weekly, then monthly on an earlier day', () => {
		const sections = rows([read, gym, water], {}, '2026-10-18', TODAY);
		expect(names(sections.notFinished)).toEqual(['Water', 'Gym', 'Read']);
		expect([sections.doToday, sections.dueSoon, sections.more]).toEqual([[], [], []]);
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
