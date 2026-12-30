import { describe, expect, it } from 'vitest';
import type { CardSpan } from './evaluate.ts';
import type { HabitRule } from './habit-rules.ts';
import { progressText } from './progress-text.ts';

const span: CardSpan = { startDate: '2026-10-01', weekStartsOn: 'monday' };
const counts = (entries: Record<string, number>) => new Map(Object.entries(entries));
const rule = (
	direction: HabitRule['direction'],
	period: HabitRule['period'],
	countMode: HabitRule['countMode'],
	target: number
): HabitRule => ({ direction, period, countMode, target });
const TODAY = '2026-10-20'; // Tuesday; its Monday week is Oct 19–25

describe('progressText', () => {
	it('day habits count the day', () => {
		const water = rule('atLeast', 'day', 'times', 8);
		expect(progressText(water, span, counts({ [TODAY]: 5 }), TODAY, TODAY)).toBe('5/8 today');
		expect(progressText(water, span, counts({ '2026-10-18': 3 }), '2026-10-18', TODAY)).toBe(
			'3/8 on Sunday'
		);
	});

	it('week habits say how many more and how many days are left, clipped to the card', () => {
		const gym = rule('atLeast', 'week', 'days', 3);
		// Tuesday through Sunday is 6 days, counting today.
		expect(progressText(gym, span, counts({ '2026-10-19': 1, [TODAY]: 1 }), TODAY, TODAY)).toBe(
			'1 more · 6 days left'
		);
		// Oct 1–4 is a 4-day stub week needing 2.
		expect(progressText(gym, span, counts({}), '2026-10-02', '2026-10-02')).toBe(
			'2 more · 3 days left'
		);
		expect(progressText(gym, span, counts({}), '2026-10-25', '2026-10-25')).toBe(
			'3 more · 1 day left'
		);
		// Backfilling last Sunday: its week is over.
		expect(progressText(gym, span, counts({ '2026-10-12': 1 }), '2026-10-18', TODAY)).toBe(
			'2 more · last week'
		);
		const met = counts({ '2026-10-19': 1, [TODAY]: 1, '2026-10-21': 1 });
		expect(progressText(gym, span, met, TODAY, TODAY)).toBe('3 of 3 this week');
	});

	it('month habits say how many more and how many days are left', () => {
		const read = rule('atLeast', 'month', 'times', 10);
		// Oct 20–31 is 12 days, counting today.
		expect(
			progressText(read, span, counts({ '2026-10-02': 3, '2026-10-12': 1 }), TODAY, TODAY)
		).toBe('6 more · 12 days left');
		expect(progressText(read, span, counts({ '2026-10-02': 12 }), TODAY, TODAY)).toBe(
			'12 of 10 this month'
		);
	});

	it("last month's rows, backfilled on the 1st–3rd, say the month is over", () => {
		const NOV_1 = '2026-11-01';
		const read = rule('atLeast', 'month', 'times', 10);
		expect(progressText(read, span, counts({ '2026-10-02': 4 }), '2026-10-31', NOV_1)).toBe(
			'6 more · last month'
		);
		// Oct 26–31 is the card's last (clipped) week.
		const gym = rule('atLeast', 'week', 'days', 3);
		expect(progressText(gym, span, counts({}), '2026-10-31', NOV_1)).toBe('3 more · last month');
	});

	it('limits read as slips against the limit', () => {
		expect(progressText(rule('atMost', 'day', 'times', 1), span, counts({}), TODAY, TODAY)).toBe(
			'0 of 1 today'
		);
		expect(
			progressText(rule('atMost', 'week', 'times', 2), span, counts({ [TODAY]: 1 }), TODAY, TODAY)
		).toBe('1 of 2 this week');
		expect(
			progressText(
				rule('atMost', 'month', 'days', 3),
				span,
				counts({ '2026-10-02': 2 }),
				TODAY,
				TODAY
			)
		).toBe('1 of 3 this month');
	});
});
