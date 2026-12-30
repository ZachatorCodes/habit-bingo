import type { CategoryId } from './categories.ts';
import { evaluateSquare, periodProgress, type CardSpan, type Counts } from './evaluate.ts';
import type { NudgeSquare } from './nudges.ts';
import type { SquareState } from './square-state.ts';
import type { TodayRowData } from './types.ts';
import type { HabitRule } from './habit-rules.ts';
import { needOn, rowText, sectionOn, type Section } from './urgency.ts';
import { logCompletesLine } from './score.ts';
import type { CardSize } from './card-layout.ts';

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

/** Daily, then weekly, then monthly: the order of an earlier day's list. */
const PERIODS = ['day', 'week', 'month'];

/**
 * Today's rows by section, most urgent first. Each row is the square as it is on `day`, and as it
 * will be after one more check-in (capped at `maxCount`) or one fewer, so the page can show the
 * result before the server answers (spec §6). `counting` is the board's, in card order.
 */
export function todayRows(
	card: CardSpan & { size: CardSize; squares: readonly TodaySquare[] },
	checkIns: ReadonlyMap<string, Counts>,
	day: string,
	today: string,
	maxCount: number,
	counting: boolean[]
): Record<Section, TodayRowData[]> {
	const sections: Record<Section, { row: TodayRowData; rank: number }[]> = {
		doToday: [],
		dueSoon: [],
		more: [],
		notFinished: [],
		done: [],
		slip: []
	};
	card.squares.forEach((square, index) => {
		if (square.isCenter) return;
		const counts = checkIns.get(square.id) ?? new Map<string, number>();
		const count = counts.get(day) ?? 0;
		const view = (dayCount: number) => {
			const next = new Map(counts);
			if (dayCount > 0) next.set(day, dayCount);
			else next.delete(day);
			const { state, progress } = evaluateSquare(square, card, next, today);
			const section = sectionOn(square, card, next, day, today, state);
			return {
				section,
				row: {
					state,
					progress: rowProgress(square, card, next, day, today, progress),
					text: rowText(square, card, next, day, today, section),
					count: dayCount
				}
			};
		};
		const now = view(count);
		const logged = view(Math.min(count + 1, maxCount));
		const bingo = logCompletesLine(
			card.size,
			counting,
			index,
			{ rule: square, counts },
			card,
			day,
			today
		);
		const spare = () => (square.period === 'day' ? 0 : needOn(square, card, counts, today).spare);
		sections[now.section].push({
			row: {
				squareId: square.id,
				icon: square.icon,
				name: square.name,
				category: square.category,
				bingo,
				...now.row,
				ifLogged: logged.row,
				ifUndone: count > 0 ? view(count - 1).row : null
			},
			rank: bingo
				? -Infinity
				: now.section === 'doToday' || now.section === 'dueSoon'
					? spare()
					: now.section === 'notFinished'
						? PERIODS.indexOf(square.period)
						: 0
		});
	});
	// A stable sort: card order within a rank.
	const sorted = (section: Section) =>
		sections[section]
			.toSorted((a, b) => (a.rank === b.rank ? 0 : a.rank - b.rank))
			.map(({ row }) => row);
	return {
		doToday: sorted('doToday'),
		dueSoon: sorted('dueSoon'),
		more: sorted('more'),
		notFinished: sorted('notFinished'),
		done: sorted('done'),
		slip: sorted('slip')
	};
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
