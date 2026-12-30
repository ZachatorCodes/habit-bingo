// The card builder's draft and its step rules. Saving and loading drafts lives in
// lib/server/card-drafts.ts.
import type { CategoryId } from './categories.ts';
import type { IconName } from '#lib/game/icons.ts';
import { monthOf } from './calendar.ts';
import type { CardSize } from './card-layout.ts';
import { targetRange, type HabitRule } from './habit-rules.ts';
import { prorateTarget } from './proration.ts';
import type { Rewards } from './types.ts';

export const STEPS = ['size', 'habits', 'board'] as const;
export type Step = (typeof STEPS)[number];

export type CardDraft = {
	month: string;
	/** Set when changing this month's existing card instead of building a new one. */
	cardId: string | null;
	size: CardSize | null;
	habitIds: string[];
	/** Target overrides by habit id; a missing habit gets its prorated target. */
	targets: Record<string, number>;
	rewards: Rewards;
	/** Habit ids by position. Null at the center, and at a square that still needs a habit. */
	layout: (string | null)[] | null;
	/** The month the board was copied from; null when built from scratch. */
	copiedFrom: string | null;
	completed: Step[];
};

export function emptyDraft(month: string): CardDraft {
	return {
		month,
		cardId: null,
		size: null,
		habitIds: [],
		targets: {},
		rewards: { bingo: '', sixty: '', blackout: '' },
		layout: null,
		copiedFrom: null,
		completed: []
	};
}

/** The builder's steps in order. A started card or a copy of an earlier one is only edited on its board. */
export function stepsFor(draft: CardDraft): Step[] {
	return draft.cardId || draft.copiedFrom ? ['board'] : [...STEPS];
}

/** The first step not yet completed, or the last one when everything is. */
export function firstOpenStep(draft: CardDraft): Step {
	return stepsFor(draft).find((step) => !draft.completed.includes(step)) ?? 'board';
}

/** A step opens once every step before it is completed. */
export function canOpen(draft: CardDraft, step: Step): boolean {
	const steps = stepsFor(draft);
	const index = steps.indexOf(step);
	return index !== -1 && steps.slice(0, index).every((s) => draft.completed.includes(s));
}

/** The draft with the given step marked done. */
export function complete(draft: CardDraft, step: Step): CardDraft {
	const done = new Set([...draft.completed, step]);
	return { ...draft, completed: stepsFor(draft).filter((s) => done.has(s)) };
}

/** What the builder needs of a habit: its icon, name and rule. */
export type PickedHabit = {
	id: string;
	icon: IconName;
	name: string;
	category: CategoryId;
} & HabitRule;

/** A square of the card being edited, as far as the builder reads it. */
type EditedSquare =
	| { isCenter: true }
	| ({
			isCenter: false;
			habitId: string | null;
			icon: IconName;
			name: string;
			category: CategoryId;
	  } & HabitRule);

/** The day the card starts: the existing card's when changing it, otherwise today. */
export function startDateOf(
	today: string,
	card: { id: string; startDate: string } | null,
	draft: CardDraft
): string {
	if (card && draft.cardId === card.id) return card.startDate;
	// Next month's card starts on the 1st.
	return draft.month === monthOf(today) ? today : `${draft.month}-01`;
}

/** The squares of the card being edited, by habit id; nothing when building a new card. */
export function keptSquares(card: { squares: readonly EditedSquare[] } | null) {
	const kept = new Map<string, PickedHabit>();
	for (const square of card?.squares ?? []) {
		if (square.isCenter || !square.habitId) continue;
		// A habit already on the card stays as snapshotted, even if the library has changed since.
		kept.set(square.habitId, { ...square, id: square.habitId });
	}
	return kept;
}

/** The target a habit starts at: the card's own for a habit already on it, otherwise prorated. */
export function startingTarget(
	habit: PickedHabit,
	kept: ReadonlyMap<string, PickedHabit>,
	startDate: string
): number {
	return kept.has(habit.id) ? habit.target : prorateTarget(habit, startDate);
}

/** Names a square and what it holds, so a form sent from an out-of-date page can be refused. */
export const squareRef = (position: number, habitId: string | null) =>
	`${position}:${habitId ?? ''}`;

/**
 * The board as the builder shows it, by position: null at the center, `habit: null` when empty. The
 * draft must have a board.
 */
export function boardSquares<H extends PickedHabit>(
	draft: CardDraft,
	habits: ReadonlyMap<string, H>,
	kept: ReadonlyMap<string, PickedHabit>,
	startDate: string
) {
	const layout = draft.layout!;
	return layout.map((id, position) => {
		if (position === Math.floor(layout.length / 2)) return null;
		const ref = squareRef(position, id);
		const habit = id === null ? undefined : habits.get(id);
		if (!habit) return { position, ref, habit: null };
		const starting = startingTarget(habit, kept, startDate);
		return {
			position,
			ref,
			habit,
			target: draft.targets[habit.id] ?? starting,
			/** The target without an adjustment. */
			starting,
			/** The library's target when the days left shortened it, otherwise null. */
			normal: starting === habit.target ? null : habit.target,
			range: targetRange(habit.direction, habit.period, habit.countMode)
		};
	});
}

/** A typed target: null when it is empty or the starting one, which needs no override. */
export function readTarget(
	typed: string,
	habit: PickedHabit,
	starting: number
): { ok: true; target: number | null } | { ok: false; message: string } {
	const text = typed.trim();
	const { min, max } = targetRange(habit.direction, habit.period, habit.countMode);
	const number = Number(text);
	if (text !== '' && (!/^\d+$/.test(text) || number < min || number > max))
		return { ok: false, message: `Pick a number from ${min} to ${max}.` };
	return { ok: true, target: text === '' || number === starting ? null : number };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === 'string';
const isStringList = (value: unknown): value is string[] =>
	Array.isArray(value) && value.every(isString);

/** Steps that drafts from before M16 can have completed. */
const RETIRED_STEPS = ['targets', 'rewards'];

/** A draft read back from storage, keeping only known fields, or null when it doesn't fit. */
export function parseDraft(data: unknown): CardDraft | null {
	if (!isObject(data)) return null;
	const { month, cardId, size, habitIds, targets, rewards, layout, completed } = data;
	if (!isString(month) || !(cardId === null || isString(cardId))) return null;
	if (!(size === null || size === 3 || size === 5) || !isStringList(habitIds)) return null;
	if (!isObject(targets) || !Object.values(targets).every((t) => Number.isFinite(t))) return null;
	if (!isObject(rewards) || ![rewards.bingo, rewards.sixty, rewards.blackout].every(isString))
		return null;
	if (!(
		layout === null ||
		(Array.isArray(layout) && layout.every((l) => l === null || isString(l)))
	))
		return null;
	if (
		!Array.isArray(completed) ||
		!completed.every((s) => [...STEPS, ...RETIRED_STEPS].includes(s))
	)
		return null;
	return {
		month,
		cardId,
		size,
		habitIds: [...habitIds],
		targets: { ...(targets as Record<string, number>) },
		rewards: {
			bingo: rewards.bingo as string,
			sixty: rewards.sixty as string,
			blackout: rewards.blackout as string
		},
		layout: layout && [...layout],
		// Missing from drafts before M16.
		copiedFrom: isString(data.copiedFrom) ? data.copiedFrom : null,
		completed: STEPS.filter((step) => completed.includes(step))
	};
}
