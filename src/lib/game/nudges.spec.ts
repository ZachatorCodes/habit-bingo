import { describe, expect, it } from 'vitest';
import type { CardSpan, Counts } from './evaluate.ts';
import type { HabitRule } from './habit-rules.ts';
import { nudges, type NudgeSquare } from './nudges.ts';
import { counts as countsNow, type SquareState } from './square-state.ts';

const span: CardSpan = { startDate: '2026-10-01', weekStartsOn: 'monday' };
const rewards = { sixty: 'Movie night', blackout: 'A weekend away' };
const days = (entries: Record<string, number>): Counts => new Map(Object.entries(entries));
const rule = (
	period: HabitRule['period'],
	countMode: HabitRule['countMode'],
	target: number,
	direction: HabitRule['direction'] = 'atLeast'
): HabitRule => ({ direction, period, countMode, target });

const square = (
	id: string,
	state: SquareState,
	habit: HabitRule = rule('month', 'days', 1),
	counts: Counts = days({}),
	counting = countsNow(state)
): NudgeSquare => ({ id, name: id, state, rule: habit, counts, counting });
const center = (state: SquareState = 'complete'): NudgeSquare => ({
	id: null,
	name: 'Center',
	state,
	rule: null,
	counts: days({}),
	counting: countsNow(state)
});

/** A 3×3 board (center at 4) from 8 habit squares. */
const board = (squares: NudgeSquare[], middle = center()) => [
	...squares.slice(0, 4),
	middle,
	...squares.slice(4)
];
const empty = (n: number, from = 0) =>
	Array.from({ length: n }, (_, i) => square(`e${from + i}`, 'empty'));

const run = (squares: NudgeSquare[], today = '2026-10-24', from = span.startDate) =>
	nudges({
		size: 3,
		span: { ...span, startDate: from },
		today,
		squares,
		rewards,
		nextMonthName: 'November'
	});

describe('nudges', () => {
	it('none on a quiet card', () => {
		expect(run(board(empty(8)), '2026-10-20')).toEqual([]);
	});

	// A center that doesn't count keeps the line nudges out of the way. The card starts Monday Oct 12.
	const only = (habit: NudgeSquare, today?: string) =>
		run(board([habit, ...empty(7)], center('buildNext')), today, '2026-10-12');
	const gym = (state: SquareState, ...dates: number[]) =>
		square(
			'Meditate',
			state,
			rule('week', 'days', 3),
			days(Object.fromEntries(dates.map((date) => [`2026-10-${date}`, 1])))
		);

	it('leaves out a weekly habit that Today already lists', () => {
		// Saturday Oct 24, 2 more by Sunday, and last week was met: it is in Do today.
		expect(only(gym('atRisk', 12, 13, 14, 19))).toEqual([]);
	});

	it.each(['empty', 'atRisk'] as const)(
		'says how to save a week that ran out of days (%s)',
		(state) => {
			// Two days are left for the 3 it needs.
			expect(only(gym(state, 12, 13, 14))).toEqual([
				{
					text: 'Meditate: log a missed day to save this week',
					to: { kind: 'sheet', squareId: 'Meditate' }
				}
			]);
		}
	);

	it.each(['empty', 'atRisk'] as const)('says last week is still short (%s)', (state) => {
		expect(only(gym(state, 12, 13), '2026-10-20')).toEqual([
			{ text: 'Meditate: last week is still short', to: { kind: 'sheet', squareId: 'Meditate' } }
		]);
	});

	it('says nothing about a lost weekly habit', () => {
		expect(only(gym('lost'))).toEqual([]);
		expect(only(gym('lost', 12, 13), '2026-10-20')).toEqual([]);
	});

	it('says when a limit is reached', () => {
		const eatOut = square('Eat out', 'atRisk', rule('month', 'days', 1, 'atMost'));
		expect(only(eatOut)).toEqual([
			{ text: 'Eat out: at the limit', to: { kind: 'sheet', squareId: 'Eat out' } }
		]);
	});

	it('a missed day still in the window is a backfill reminder, newest first', () => {
		const water = square('Water', 'atRisk', rule('day', 'times', 1), days({ '2026-10-24': 1 }));
		expect(run(board([water, ...empty(7)], center('buildNext')))).toEqual([
			{
				text: "You didn't log Water yesterday: still time",
				to: { kind: 'day', date: '2026-10-23' }
			}
		]);
		const yesterdayDone = square(
			'Water',
			'atRisk',
			rule('day', 'times', 1),
			days({ '2026-10-24': 1, '2026-10-23': 1, '2026-10-22': 1 })
		);
		expect(run(board([yesterdayDone, ...empty(7)], center('buildNext')))[0].text).toBe(
			"You didn't log Water on Wednesday: still time"
		);
		// Limits and met days give no reminder.
		const allDone = square(
			'Water',
			'held',
			rule('day', 'times', 1),
			days({ '2026-10-21': 1, '2026-10-22': 1, '2026-10-23': 1 })
		);
		expect(run(board([allDone, ...empty(7)], center('buildNext')))).toEqual([]);
		const slip = square('Candy', 'held', rule('day', 'times', 1, 'atMost'));
		expect(run(board([slip, ...empty(7)], center('buildNext')))).toEqual([]);
	});

	it('one square from a bingo, only before the first one', () => {
		const twice = square('c', 'empty', rule('month', 'days', 2));
		// Without the center, only the top row is close.
		const near = board(
			[square('a', 'complete'), square('b', 'held'), twice, ...empty(5)],
			center('buildNext')
		);
		expect(run(near, '2026-10-20')[0]).toEqual({
			text: '1 square from a bingo',
			to: { kind: 'card' }
		});
		const won = board([
			square('a', 'complete'),
			square('b', 'complete'),
			square('c', 'complete'),
			...empty(5)
		]);
		expect(run(won, '2026-10-20').map((n) => n.text)).not.toContain('1 square from a bingo');
	});

	it('names the habit when one check-in completes the bingo', () => {
		const biking = square('Go biking', 'empty', rule('month', 'times', 1));
		const near = board([square('a', 'complete'), square('b', 'complete'), biking, ...empty(5)]);
		expect(run(near, '2026-10-20')[0]).toEqual({
			text: 'Go biking completes a bingo',
			to: { kind: 'sheet', squareId: 'Go biking' }
		});
	});

	it('within 2 squares of a reward tier names the reward, in the last 7 days', () => {
		// The center plus 2 counting: 3 of the 5 needed.
		const three = board([
			square('a', 'complete'),
			...empty(5),
			square('b', 'held'),
			square('c', 'empty')
		]);
		// Before the last week every held square is untested, so "close" means nothing yet.
		expect(run(three, '2026-10-24').map((n) => n.text)).not.toContain('2 squares from Movie night');
		// Oct 25 opens the last 7 days of October.
		expect(run(three, '2026-10-25')).toContainEqual({
			text: '2 squares from Movie night',
			to: { kind: 'card' }
		});
		// 8 counting: 1 from blackout (5 squares already reached).
		const eight = board([
			...['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => square(id, 'complete')),
			square('h', 'empty')
		]);
		expect(run(eight, '2026-10-27')).toContainEqual({
			text: '1 square from A weekend away',
			to: { kind: 'card' }
		});
	});

	it('the next month nudge counts the days left', () => {
		// Oct 27–31 is 5 days.
		expect(run(board(empty(8), center('buildNext')), '2026-10-27')).toEqual([
			{
				text: "Build November's card to keep your center square: 5 days left",
				to: { kind: 'next' }
			}
		]);
		expect(run(board(empty(8), center('buildNext')), '2026-10-31')[0].text).toBe(
			"Build November's card to keep your center square: 1 day left"
		);
	});

	it('on-track squares that count at month end make a "keep it up" bingo nudge', () => {
		const limit = rule('month', 'days', 3, 'atMost');
		const pending = (id: string) => square(id, 'held', limit, days({}), false);
		const near = board([pending('a'), pending('b'), ...empty(6)]);
		expect(run(near, '2026-10-20')).toContainEqual({
			text: 'Keep it up: 1 square from a bingo by month end',
			to: { kind: 'card' }
		});
		// A lost or unstarted square is not on track.
		const off = board(
			[pending('a'), square('b', 'lost', limit, days({}), false), ...empty(6)],
			center('buildNext')
		);
		expect(run(off, '2026-10-20').map((n) => n.text)).not.toContain(
			'Keep it up: 1 square from a bingo by month end'
		);
	});

	it('the reward nudge counts on-track squares in the last week', () => {
		const limit = rule('month', 'days', 3, 'atMost');
		const onTrack = (id: string) => square(id, 'held', limit, days({}), false);
		// The center, one goal and two limits kept so far: 4 of the 5 needed.
		const four = board([square('a', 'complete'), onTrack('b'), onTrack('c'), ...empty(5)]);
		expect(run(four, '2026-10-25')).toContainEqual({
			text: '1 square from Movie night',
			to: { kind: 'card' }
		});
		// On track for 5, though only 2 count yet.
		const five = board([square('a', 'complete'), ...['b', 'c', 'd'].map(onTrack), ...empty(4)]);
		expect(run(five, '2026-10-25')).toContainEqual({
			text: 'On track for Movie night',
			to: { kind: 'card' }
		});
	});

	it('shows at most 3, most urgent first', () => {
		const water = square('Water', 'atRisk', rule('day', 'times', 1), days({ '2026-10-27': 1 }));
		const gym = square('Gym', 'atRisk', rule('week', 'days', 4), days({}));
		const squares = board([water, gym, square('a', 'complete'), ...empty(5)], center('buildNext'));
		expect(run(squares, '2026-10-27').map((n) => n.to.kind)).toEqual(['sheet', 'day', 'card']);
	});
});
