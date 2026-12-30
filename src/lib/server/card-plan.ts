// Checks a card plan before anything is written: the habits, their targets, the board and the rewards.
import { CARD_SIZES, isValidLayout, type CardSize } from '#lib/game/card-layout.ts';
import { normalizeRule, targetRange } from '#lib/game/habit-rules.ts';
import { prorateTarget } from '#lib/game/proration.ts';
import type { Habit, Rewards } from '#lib/game/types.ts';
import type { CardSquare } from '#lib/server/cards.ts';
import type { Db } from '#lib/server/db/client.ts';
import { listHabits } from '#lib/server/habits.ts';

export type CardPlan = {
	size: CardSize;
	habitIds: string[];
	/** Overrides only; a missing habit gets its prorated target. */
	targets: Record<string, number>;
	rewards: Rewards;
	/** Habit ids by board position, null at the center square. */
	layout: (string | null)[];
	/** The card's month: the person's current month (the default) or, in its last 7 days, the next. */
	month?: string;
};

export type CardError = {
	ok: false;
	field: 'exists' | 'locked' | 'month' | 'habits' | 'targets' | 'layout' | keyof Rewards;
	message: string;
};

const REWARD_MESSAGE = 'Write a reward (up to 80 characters).';

export function validateRewards(input: Rewards): { ok: true; value: Rewards } | CardError {
	const value = { bingo: '', sixty: '', blackout: '' };
	for (const field of ['bingo', 'sixty', 'blackout'] as const) {
		const text = input[field].trim();
		if (text.length < 1 || text.length > 80) return { ok: false, field, message: REWARD_MESSAGE };
		value[field] = text;
	}
	return { ok: true, value };
}

/**
 * By board position, null at the FREE square. `habit` is set for habits new to the card, which
 * get a fresh snapshot; a habit already on the card keeps its square as it is.
 */
export type Board = ({ habitId: string; target: number; habit: Habit | null } | null)[];

export type KeptSquare = Extract<CardSquare, { isCenter: false }>;

type Sources = { active: ReadonlyMap<string, Habit>; kept: ReadonlyMap<string, KeptSquare> };

function checkHabits(ids: string[], size: CardSize, { active, kept }: Sources): CardError | null {
	const valid =
		ids.length === CARD_SIZES[size].habits &&
		new Set(ids).size === ids.length &&
		ids.every((id) => active.has(id) || kept.has(id));
	return valid ? null : { ok: false, field: 'habits', message: 'Pick from your habits.' };
}

/** One habit's target: the override when there is one, the card's own when kept, else prorated. */
function resolveTarget(
	id: string,
	overrides: Record<string, number>,
	startDate: string,
	{ active, kept }: Sources
): number | CardError {
	const source = kept.get(id) ?? active.get(id)!;
	const override = Object.hasOwn(overrides, id) ? overrides[id] : undefined;
	if (override === undefined)
		return kept.has(id) ? source.target : prorateTarget(source, startDate);
	const rule = normalizeRule({ ...source, target: override });
	if (rule.ok) return rule.rule.target;
	const { min, max } = targetRange(source.direction, source.period, source.countMode);
	return {
		ok: false,
		field: 'targets',
		message: `Pick a number from ${min} to ${max} for ${source.name}.`
	};
}

/**
 * Checks a plan and works out each square's target. Habits must be the person's active habits,
 * except ones already on the card (`kept`, by habit id), which stay as snapshotted: their rule is
 * the square's, and their target only changes through an override.
 */
export async function resolvePlan({
	db,
	userId,
	size,
	plan,
	startDate,
	kept = new Map()
}: {
	db: Db;
	userId: string;
	size: CardSize;
	plan: Omit<CardPlan, 'size'>;
	startDate: string;
	kept?: ReadonlyMap<string, KeptSquare>;
}): Promise<{ ok: true; value: { rewards: Rewards; board: Board } } | CardError> {
	const sources = { active: new Map((await listHabits(db, userId)).map((h) => [h.id, h])), kept };
	const problem = checkHabits(plan.habitIds, size, sources);
	if (problem) return problem;

	const targets = new Map<string, number>();
	for (const id of plan.habitIds) {
		const target = resolveTarget(id, plan.targets, startDate, sources);
		if (typeof target !== 'number') return target;
		targets.set(id, target);
	}
	if (!isValidLayout(plan.layout, plan.habitIds, size))
		return { ok: false, field: 'layout', message: 'Shuffle the board again.' };
	const rewards = validateRewards(plan.rewards);
	if (!rewards.ok) return rewards;

	const board = plan.layout.map((id) =>
		id === null
			? null
			: {
					habitId: id,
					target: targets.get(id)!,
					habit: kept.has(id) ? null : sources.active.get(id)!
				}
	);
	return { ok: true, value: { rewards: rewards.value, board } };
}

export function snapshot(habit: Habit, target: number) {
	return {
		habitId: habit.id,
		icon: habit.icon,
		name: habit.name,
		category: habit.category,
		direction: habit.direction,
		period: habit.period,
		countMode: habit.countMode,
		target,
		isPrivate: habit.isPrivate
	};
}
