import type { CategoryId } from './categories.ts';
import { evaluateSquare, periodProgress, type CardSpan, type Counts } from './evaluate.ts';
import type { NudgeSquare } from './nudges.ts';
import type { SquareState } from './square-state.ts';
import type { TodayRowData } from './types.ts';
import type { HabitRule } from './habit-rules.ts';
import { progressText, weekProgress } from './progress-text.ts';

/** Where a habit appears on Today (spec §4.5). */
export type TodaySection = 'doToday' | 'thisWeek' | 'done' | 'anytime' | 'slip';

/**
 * Limits are slips, earn squares are "anytime this month", day habits are "do today" and week
 * habits "this week" until `day` (or its week) is met, then "done".
 */
export function todaySection(
	rule: HabitRule,
	span: CardSpan,
	counts: Counts,
	day: string
): TodaySection {
	if (rule.direction === 'atMost') return 'slip';
	if (rule.period === 'month') return 'anytime';
	if (rule.period === 'day') return (counts.get(day) ?? 0) >= rule.target ? 'done' : 'doToday';
	const { required, progress } = weekProgress(rule, span, counts, day);
	return progress >= required ? 'done' : 'thisWeek';
}

/**
 * How full a row is: the day being viewed (or its week), so a log always shows, even on a lost habit.
 * Monthly goals match their square, and limits stay empty: their count is slips.
 */
function rowProgress(
	rule: HabitRule,
	span: CardSpan,
	counts: Counts,
	day: string,
	today: string,
	square: number
): number {
	if (rule.direction === 'atMost') return 0;
	return rule.period === 'month' ? square : periodProgress(rule, span, counts, day, today);
}

type TodaySquare =
	| { id: string; isCenter: true }
	| ({
			id: string;
			isCenter: false;
			icon: string;
			name: string;
			category: CategoryId;
	  } & HabitRule);

/**
 * Today's rows by section. Each row is the square as it is on `day`, and as it will be after one
 * more check-in (capped at `maxCount`) or one fewer, so the page can show the result before the
 * server answers (spec §6).
 */
export function todayRows(
	card: CardSpan & { squares: readonly TodaySquare[] },
	checkIns: ReadonlyMap<string, Counts>,
	day: string,
	today: string,
	maxCount: number
): Record<TodaySection, TodayRowData[]> {
	const sections: Record<TodaySection, TodayRowData[]> = {
		doToday: [],
		thisWeek: [],
		done: [],
		anytime: [],
		slip: []
	};
	for (const square of card.squares) {
		if (square.isCenter) continue;
		const counts = checkIns.get(square.id) ?? new Map<string, number>();
		const count = counts.get(day) ?? 0;
		const view = (dayCount: number) => {
			const next = new Map(counts);
			if (dayCount > 0) next.set(day, dayCount);
			else next.delete(day);
			const { state, progress } = evaluateSquare(square, card, next, today);
			return {
				state,
				progress: rowProgress(square, card, next, day, today, progress),
				text: progressText(square, card, next, day, today),
				count: dayCount
			};
		};
		sections[todaySection(square, card, counts, day)].push({
			squareId: square.id,
			icon: square.icon,
			name: square.name,
			category: square.category,
			...view(count),
			ifLogged: view(Math.min(count + 1, maxCount)),
			ifUndone: count > 0 ? view(count - 1) : null
		});
	}
	return sections;
}

/** The heads-up nudges' view of each square: the card's rule and counts beside the board's view. */
export function nudgeSquares(
	squares: readonly (
		{ id: string; isCenter: true } | ({ id: string; isCenter: false } & HabitRule)
	)[],
	board: readonly { name: string; state: SquareState; counting: boolean }[],
	checkIns: ReadonlyMap<string, Counts>
): NudgeSquare[] {
	return squares.map((square, index) => ({
		id: square.isCenter ? null : square.id,
		name: board[index].name,
		state: board[index].state,
		counting: board[index].counting,
		rule: square.isCenter ? null : square,
		counts: checkIns.get(square.id) ?? new Map<string, number>()
	}));
}
