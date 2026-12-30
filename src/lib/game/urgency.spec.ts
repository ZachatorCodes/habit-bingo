import { describe, expect, it } from 'vitest';
import type { CardSpan } from './evaluate.ts';
import type { HabitRule } from './habit-rules.ts';
import { progressText } from './progress-text.ts';
import type { SquareState } from './square-state.ts';
import { rowText, sectionOn } from './urgency.ts';

const span: CardSpan = { startDate: '2026-10-01', weekStartsOn: 'monday' };
const rule = (
	direction: HabitRule['direction'],
	period: HabitRule['period'],
	countMode: HabitRule['countMode'],
	target: number
): HabitRule => ({ direction, period, countMode, target });
/** October days as counts: `19` is one check-in on the 19th, `[19, 3]` three. */
const oct = (...days: (number | [number, number])[]) =>
	new Map(
		days.map((d): [string, number] => {
			const [day, count] = typeof d === 'number' ? [d, 1] : d;
			return [`2026-10-${String(day).padStart(2, '0')}`, count];
		})
	);

const gym = rule('atLeast', 'week', 'days', 3);
const steps = rule('atLeast', 'week', 'times', 10);
const water = rule('atLeast', 'day', 'times', 8);
const monthly = (target: number) => rule('atLeast', 'month', 'days', target);

type Case = {
	habit: HabitRule;
	today: number;
	logged: ReturnType<typeof oct>;
	section: string;
	text: string;
	state?: SquareState;
	from?: string;
};

// Oct 19 is a Monday, Oct 25 a Sunday, and Oct 31 a Saturday.
const CASES: Record<string, Case[]> = {
	'3 days a week moves up as its days run out': [
		{ habit: gym, today: 22, logged: oct(19), section: 'more', text: '2 more · 4 days left' },
		{
			habit: gym,
			today: 23,
			logged: oct(19),
			section: 'dueSoon',
			text: '2 more by Sunday, 1 day to spare'
		},
		{
			habit: gym,
			today: 24,
			logged: oct(19),
			section: 'doToday',
			text: '2 more by Sunday, do it today'
		},
		{ habit: gym, today: 25, logged: oct(19, 24), section: 'doToday', text: '1 more today' },
		{ habit: gym, today: 25, logged: oct(19, 24, 25), section: 'done', text: '3 of 3 this week' }
	],
	'once today is logged, the rest waits for tomorrow': [
		{ habit: gym, today: 24, logged: oct(19, 24), section: 'dueSoon', text: '1 more tomorrow' },
		{
			habit: gym,
			today: 23,
			logged: oct(23),
			section: 'dueSoon',
			text: '2 more by Sunday, next one tomorrow'
		}
	],
	'a week that can no longer be met waits in More': [
		{ habit: gym, today: 25, logged: oct(19), section: 'more', text: '2 more · 1 day left' }
	],
	'a week cut short by the end of the month names its real last day': [
		{
			habit: gym,
			today: 30,
			logged: oct(26),
			section: 'doToday',
			text: '2 more by Saturday, do it today'
		}
	],
	'more times than days left stays in Do today until enough is logged': [
		{
			habit: steps,
			today: 19,
			logged: oct(),
			section: 'doToday',
			text: '10 more by Sunday, do it today'
		},
		{
			habit: steps,
			today: 19,
			logged: oct([19, 3]),
			section: 'doToday',
			text: '7 more by Sunday, do it today'
		},
		{
			habit: steps,
			today: 19,
			logged: oct([19, 4]),
			section: 'dueSoon',
			text: '6 more by Sunday, next one tomorrow'
		},
		{ habit: steps, today: 25, logged: oct([19, 7]), section: 'doToday', text: '3 more today' }
	],
	'a short first week warns too': [
		{
			habit: gym,
			today: 23,
			logged: oct(),
			state: 'empty',
			from: '2026-10-23',
			section: 'more',
			text: '1 more · 3 days left'
		},
		{
			habit: gym,
			today: 24,
			logged: oct(),
			state: 'empty',
			from: '2026-10-23',
			section: 'dueSoon',
			text: '1 more by Sunday, 1 day to spare'
		},
		{
			habit: rule('atLeast', 'week', 'days', 1),
			today: 25,
			logged: oct(),
			state: 'empty',
			from: '2026-10-25',
			section: 'more',
			text: 'Nothing needed this week'
		},
		{
			habit: rule('atLeast', 'week', 'days', 1),
			today: 25,
			logged: oct(25),
			from: '2026-10-25',
			section: 'done',
			text: '1 of 0 this week'
		}
	],
	'daily habits are due today, unless lost': [
		{ habit: water, today: 20, logged: oct(), section: 'doToday', text: '0/8 today' },
		{ habit: water, today: 20, logged: oct([20, 5]), section: 'doToday', text: '5/8 today' },
		{
			habit: water,
			today: 20,
			logged: oct([20, 5]),
			state: 'lost',
			section: 'more',
			text: '5/8 today'
		},
		{
			habit: water,
			today: 20,
			logged: oct([20, 8]),
			state: 'lost',
			section: 'done',
			text: '8/8 today'
		}
	],
	'a lost weekly habit waits in More': [
		{
			habit: gym,
			today: 24,
			logged: oct(19),
			state: 'lost',
			section: 'more',
			text: '2 more · 2 days left'
		}
	],
	'monthly goals are due soon in the last 7 days, or when days run out': [
		{
			habit: monthly(4),
			today: 24,
			logged: oct(1, 2, 3),
			section: 'more',
			text: '1 more · 8 days left'
		},
		{
			habit: monthly(4),
			today: 25,
			logged: oct(1, 2, 3),
			section: 'dueSoon',
			text: '1 more by October 31, 6 days to spare'
		},
		{
			habit: monthly(4),
			today: 31,
			logged: oct(1, 2, 3),
			section: 'doToday',
			text: '1 more today'
		},
		{
			habit: monthly(20),
			today: 20,
			logged: oct(1, 2, 3, 4, 5, 6, 7, 8),
			section: 'doToday',
			text: '12 more by October 31, do it today'
		},
		{
			habit: monthly(20),
			today: 20,
			logged: oct(1, 2, 3, 4, 5),
			section: 'more',
			text: '15 more · 12 days left'
		},
		{
			habit: monthly(4),
			today: 20,
			logged: oct(1, 2, 3, 4),
			section: 'done',
			text: '4 of 4 this month'
		}
	],
	'limits are slips': [
		{
			habit: rule('atMost', 'month', 'days', 3),
			today: 20,
			logged: oct(1),
			section: 'slip',
			text: '1 of 3 this month'
		}
	]
};

describe("today's view", () => {
	for (const [name, cases] of Object.entries(CASES)) {
		it.each(cases)(
			`${name}: Oct $today is $section, "$text"`,
			({ habit, today, logged, section, text, state = 'held', from = span.startDate }) => {
				const day = `2026-10-${today}`;
				const card = { ...span, startDate: from };
				const found = sectionOn(habit, card, logged, day, day, state);
				expect(found).toBe(section);
				expect(rowText(habit, card, logged, day, day, found)).toBe(text);
			}
		);
	}
});

describe('an earlier day', () => {
	const [day, today] = ['2026-10-18', '2026-10-20'];
	it.each([
		['daily', water, oct([18, 3]), 'notFinished'],
		['weekly', gym, oct(12), 'notFinished'],
		['monthly', monthly(4), oct(2), 'notFinished'],
		['met daily', water, oct([18, 8]), 'done'],
		['met weekly', gym, oct(12, 13, 14), 'done'],
		['met monthly', monthly(1), oct(2), 'done'],
		['limit', rule('atMost', 'day', 'times', 1), oct(), 'slip']
	] as const)('%s', (_, habit, logged, section) => {
		for (const state of ['held', 'lost'] as const) {
			expect(sectionOn(habit, span, logged, day, today, state)).toBe(section);
		}
		expect(rowText(habit, span, logged, day, today, section)).toBe(
			progressText(habit, span, logged, day, today)
		);
	});

	it('says when a finished week needed nothing', () => {
		const card: CardSpan = { ...span, startDate: '2026-10-18' };
		const once = rule('atLeast', 'week', 'days', 1);
		expect(sectionOn(once, card, oct(), day, today, 'empty')).toBe('done');
		expect(rowText(once, card, oct(), day, today, 'done')).toBe('Nothing needed this week');
	});

	it("last month's last day never talks about tomorrow", () => {
		const section = sectionOn(gym, span, oct(), '2026-10-31', '2026-11-01', 'held');
		expect(section).toBe('notFinished');
		expect(rowText(gym, span, oct(), '2026-10-31', '2026-11-01', section)).toBe(
			'3 more · last month'
		);
	});
});
