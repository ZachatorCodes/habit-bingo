import { backfillDates } from './backfill.ts';
import { addDays, daysLeftInMonth, WEEKDAYS, weekday } from './calendar.ts';
import { CARD_SIZES, type CardSize } from './card-layout.ts';
import { progressBetween, type CardSpan, type Counts } from './evaluate.ts';
import type { HabitRule } from './habit-rules.ts';
import { canBuildNextMonth } from './next-month.ts';
import { completeLines, lineIndexes, logCompletesLine, reachedTiers } from './score.ts';
import type { SquareState } from './square-state.ts';
import { needOn, outOfDays } from './urgency.ts';
import { clippedWeeks } from './weeks.ts';

/** A board square for nudges: the center has no id or rule. */
export type NudgeSquare = {
	id: string | null;
	name: string;
	state: SquareState;
	rule: HabitRule | null;
	counts: Counts;
	/** Counts toward lines and tiers now (see `evaluateSquare`). */
	counting: boolean;
};

export type Nudge = {
	text: string;
	to:
		| { kind: 'sheet'; squareId: string }
		| { kind: 'day'; date: string }
		| { kind: 'card' }
		| { kind: 'next' };
};

const MAX_NUDGES = 3;

/**
 * Today's "Heads up" (spec §4.8 and M15), most urgent first and at most 3: weekly habits only an
 * earlier day can save, reached limits, missed days still in the backfill window, one square from a
 * first bingo, and in the last 7 days, within 2 of a reward tier and next month's card while the
 * center waits for it. What Today's list already says is left out.
 */
export function nudges(input: {
	size: CardSize;
	span: CardSpan;
	today: string;
	squares: NudgeSquare[];
	rewards: { sixty: string; blackout: string };
	nextMonthName: string;
}): Nudge[] {
	const { size, span, today, squares, rewards } = input;
	const found: Nudge[] = [];

	// 1. A weekly habit that only an earlier day can still save, and limits that are reached. What is
	// left for this week is on Today's list already, and a missed day is the reminder below.
	for (const { id, name, rule, state, counts } of squares) {
		if (!id || !rule || state === 'lost') continue;
		const say = (why: string) =>
			found.push({ text: `${name}: ${why}`, to: { kind: 'sheet', squareId: id } });
		if (rule.direction === 'atMost') {
			if (state === 'atRisk') say('at the limit');
		} else if (rule.period === 'week') {
			const lastWeekShort = clippedWeeks(rule, span.startDate, span.weekStartsOn).some(
				(week) =>
					week.end < today && progressBetween(rule, counts, week.start, week.end) < week.required
			);
			if (lastWeekShort) say('last week is still short');
			else if (outOfDays(rule, needOn(rule, span, counts, today)))
				say('log a missed day to save this week');
		}
	}

	// 2. A missed day that can still be logged, newest first.
	for (const square of squares) {
		const habit = square.rule;
		if (!habit || habit.period !== 'day' || habit.direction !== 'atLeast') continue;
		const missed = backfillDates(today, span.startDate).find(
			(date) => date !== today && (square.counts.get(date) ?? 0) < habit.target
		);
		if (!missed) continue;
		const when = missed === addDays(today, -1) ? 'yesterday' : `on ${WEEKDAYS[weekday(missed)]}`;
		found.push({
			text: `You didn't log ${square.name} ${when}: still time`,
			to: { kind: 'day', date: missed }
		});
	}

	const counting = squares.map((square) => square.counting);
	// On track: counts now, or a held / at-risk habit that counts at month end if it keeps up.
	const onTrack = squares.map(
		(square) =>
			square.counting ||
			(square.rule !== null && (square.state === 'held' || square.state === 'atRisk'))
	);
	const reached = reachedTiers(counting, size);

	// 3. One square from a first bingo; "keep it up" when the line also needs month-end squares.
	if (completeLines(counting, size).length === 0) {
		const near = lineIndexes(size).filter(
			(line) => line.filter((index) => onTrack[index]).length === size - 1
		);
		if (near.length > 0) {
			const now = near.some((line) => line.every((index) => counting[index] || !onTrack[index]));
			// Its row may be folded away on Today, so name the habit when one check-in does it.
			const last = squares.find(
				({ rule, counts }, index) =>
					rule && logCompletesLine(size, counting, index, { rule, counts }, span, today, today)
			);
			found.push(
				last?.id
					? { text: `${last.name} completes a bingo`, to: { kind: 'sheet', squareId: last.id } }
					: {
							text: now
								? '1 square from a bingo'
								: 'Keep it up: 1 square from a bingo by month end',
							to: { kind: 'card' }
						}
			);
		}
	}

	// 4. Within 2 on-track squares of a reward not yet reached, in the last 7 days only.
	const lastWeek = canBuildNextMonth(today);
	const total = onTrack.filter(Boolean).length;
	const tiers = [
		{ tier: 'sixtyPercent', need: CARD_SIZES[size].sixtyThreshold, reward: rewards.sixty },
		{ tier: 'blackout', need: size * size, reward: rewards.blackout }
	] as const;
	for (const { tier, need, reward } of tiers) {
		const left = need - total;
		if (!lastWeek || reached.includes(tier) || left > 2) continue;
		found.push({
			text:
				left <= 0
					? `On track for ${reward}`
					: `${left} square${left === 1 ? '' : 's'} from ${reward}`,
			to: { kind: 'card' }
		});
	}

	// 5. Next month's card, while the center waits for it.
	if (lastWeek && squares.some((square) => square.state === 'buildNext')) {
		const left = daysLeftInMonth(today);
		found.push({
			text: `Build ${input.nextMonthName}'s card to keep your center square: ${left} day${left === 1 ? '' : 's'} left`,
			to: { kind: 'next' }
		});
	}

	return found.slice(0, MAX_NUDGES);
}
