// Changing the board of a card being built: copy, place, swap, shuffle. Every function returns a new
// draft whose `habitIds` and `targets` follow its layout.
import { CARD_SIZES, shuffleLayout, type CardSize } from './card-layout.ts';
import { emptyDraft, squareRef, type CardDraft } from './card-draft.ts';
import type { Rewards } from './types.ts';

type Layout = (string | null)[];

const centerOf = (layout: Layout) => Math.floor(layout.length / 2);

const without = (targets: Record<string, number>, kept: ReadonlySet<string>) =>
	Object.fromEntries(Object.entries(targets).filter(([id]) => kept.has(id)));

function withLayout(draft: CardDraft, layout: Layout): CardDraft {
	const habitIds = layout.filter((id) => id !== null);
	return { ...draft, layout, habitIds, targets: without(draft.targets, new Set(habitIds)) };
}

/** Whether `position` is a square a habit can sit on: on the board, and not the center. */
const isSeat = (layout: Layout, position: number) =>
	position in layout && position !== centerOf(layout);

/**
 * A draft for `month` with an earlier card's size, layout and rewards. Habits no longer active leave
 * their square empty. Targets are left out, so each habit gets the library's own (prorated) target.
 */
export function copyCard(
	card: {
		month: string;
		size: CardSize;
		rewards: Rewards;
		squares: readonly ({ isCenter: true } | { isCenter: false; habitId: string | null })[];
	},
	month: string,
	activeIds: ReadonlySet<string>
): CardDraft {
	const layout = card.squares.map((square) =>
		!square.isCenter && square.habitId && activeIds.has(square.habitId) ? square.habitId : null
	);
	return withLayout(
		{
			...emptyDraft(month),
			size: card.size,
			rewards: { ...card.rewards },
			copiedFrom: card.month,
			completed: ['size', 'habits']
		},
		layout
	);
}

/** An empty draft that keeps the rewards, which are a chore to type again. */
export function startFresh(draft: CardDraft): CardDraft {
	return { ...emptyDraft(draft.month), rewards: draft.rewards };
}

/** The position a `squareRef` names, or null when that square has changed since or can't be used. */
export function squareAt(draft: CardDraft, ref: string): number | null {
	const position = Number.parseInt(ref);
	const { layout } = draft;
	if (!layout || !isSeat(layout, position)) return null;
	return squareRef(position, layout[position]) === ref ? position : null;
}

/** Puts a habit in one square; nothing else moves. Null when it can't go there. */
export function placeHabit(draft: CardDraft, position: number, habitId: string): CardDraft | null {
	const { layout } = draft;
	if (!layout || !isSeat(layout, position) || layout.includes(habitId)) return null;
	return withLayout(draft, layout.with(position, habitId));
}

/** Trades two squares, empty ones included. Null when either can't move. */
export function swapSquares(draft: CardDraft, a: number, b: number): CardDraft | null {
	const { layout } = draft;
	if (!layout || a === b || !isSeat(layout, a) || !isSeat(layout, b)) return null;
	return withLayout(draft, layout.with(a, layout[b]).with(b, layout[a]));
}

/** Moves every square but the center, empty ones included. The draft must have a board. */
export function shuffleBoard(draft: CardDraft, random: () => number): CardDraft {
	const layout = draft.layout!;
	const seats = layout.filter((_, position) => isSeat(layout, position));
	return withLayout(draft, shuffleLayout(seats, draft.size!, random));
}

/**
 * Seats the picked habits. Habits already on the board stay where they are and new ones
 * take the freed squares; without a board yet, everything is shuffled. Squares without a pick stay
 * empty. The draft must have a size.
 */
export function seatHabits(draft: CardDraft, habitIds: string[], random: () => number): CardDraft {
	const { layout } = draft;
	const size = draft.size!;
	if (layout?.length !== CARD_SIZES[size].squares) {
		const seats = Array.from({ length: CARD_SIZES[size].habits }, (_, i) => habitIds[i] ?? null);
		return withLayout(draft, shuffleLayout(seats, size, random));
	}
	const waiting = habitIds.filter((id) => !layout.includes(id));
	const picked = new Set(habitIds);
	return withLayout(
		draft,
		layout.map((id, position) => {
			if (!isSeat(layout, position)) return null;
			return id !== null && picked.has(id) ? id : (waiting.shift() ?? null);
		})
	);
}

/** Empties the squares of habits that can no longer be used. The same draft when there are none. */
export function withoutMissing(draft: CardDraft, usableIds: ReadonlySet<string>): CardDraft {
	if (draft.habitIds.every((id) => usableIds.has(id))) return draft;
	if (draft.layout)
		return withLayout(
			draft,
			draft.layout.map((id) => (id !== null && usableIds.has(id) ? id : null))
		);
	return {
		...draft,
		habitIds: draft.habitIds.filter((id) => usableIds.has(id)),
		targets: without(draft.targets, usableIds)
	};
}

/** What a card still needs before it can start: squares without a habit, and unwritten rewards. */
export function gaps(draft: CardDraft): { squares: number[]; rewards: (keyof Rewards)[] } {
	const layout = draft.layout ?? [];
	return {
		squares: layout.flatMap((id, position) =>
			id === null && isSeat(layout, position) ? [position] : []
		),
		rewards: (['bingo', 'sixty', 'blackout'] as const).filter((key) => !draft.rewards[key].trim())
	};
}
