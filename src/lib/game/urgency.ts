import { addDays, lastDayOf, monthName, monthOf, WEEKDAYS, weekday } from './calendar.ts';
import { progressBetween, type CardSpan, type Counts } from './evaluate.ts';
import type { HabitRule } from './habit-rules.ts';
import { canBuildNextMonth } from './next-month.ts';
import { progressText, weekProgress } from './progress-text.ts';
import type { SquareState } from './square-state.ts';

/** Where a habit appears on Today, by how soon it needs you (M15 spec). */
export type Section = 'doToday' | 'dueSoon' | 'more' | 'notFinished' | 'done' | 'slip';

/** What a week or month goal still needs by `end`. `short` is never below 0. */
export type Need = { required: number; short: number; spare: number; end: string; logged: boolean };

/**
 * Spare days: the days that can still help, minus the check-ins still needed at one a day. Today
 * helps until something is logged on it.
 */
export function needOn(rule: HabitRule, span: CardSpan, counts: Counts, today: string): Need {
	const { required, progress, end } = goalOn(rule, span, counts, today);
	const short = Math.max(required - progress, 0);
	const logged = (counts.get(today) ?? 0) > 0;
	let days = logged ? 0 : 1;
	for (let d = today; d < end; d = addDays(d, 1)) days++;
	return { required, short, spare: days - short, end, logged };
}

/** The week or month goal holding `day`. */
function goalOn(rule: HabitRule, span: CardSpan, counts: Counts, day: string) {
	if (rule.period === 'week') return weekProgress(rule, span, counts, day);
	const end = lastDayOf(monthOf(span.startDate));
	return {
		required: rule.target,
		progress: progressBetween(rule, counts, span.startDate, end),
		end
	};
}

/** Too few days are left for a goal counted in days, even using every one of them. */
export function outOfDays(rule: HabitRule, need: Need): boolean {
	return rule.countMode === 'days' && need.spare < 0;
}

/** The habit's section on `day`. Urgency only means something today; earlier days list what is short. */
export function sectionOn(
	rule: HabitRule,
	span: CardSpan,
	counts: Counts,
	day: string,
	today: string,
	state: SquareState
): Section {
	if (rule.direction === 'atMost') return 'slip';
	const daily = rule.period === 'day';
	const { required, progress } = daily
		? { required: rule.target, progress: counts.get(day) ?? 0 }
		: goalOn(rule, span, counts, day);
	if (day !== today) return progress >= required ? 'done' : 'notFinished';
	if (progress === 0 && required === 0) return 'more';
	if (progress >= required) return 'done';
	if (state === 'lost') return 'more';
	if (daily) return 'doToday';
	const need = needOn(rule, span, counts, today);
	if (outOfDays(rule, need)) return 'more';
	// Once today is logged only a goal in times can still need more of it.
	if (need.spare < 0 || (need.spare === 0 && !need.logged)) return 'doToday';
	if (need.spare <= 1 || (rule.period === 'month' && canBuildNextMonth(today))) return 'dueSoon';
	return 'more';
}

/** The row's words: the deadline when it needs you soon, else its progress. */
export function rowText(
	rule: HabitRule,
	span: CardSpan,
	counts: Counts,
	day: string,
	today: string,
	section: Section
): string {
	if (rule.period === 'week' && rule.direction === 'atLeast') {
		const { required, progress } = weekProgress(rule, span, counts, day);
		if (required === 0)
			return progress === 0 ? 'Nothing needed this week' : `${progress} this week`;
	}
	if (rule.period === 'day' || (section !== 'doToday' && section !== 'dueSoon'))
		return progressText(rule, span, counts, day, today);

	const { short, spare, end } = needOn(rule, span, counts, today);
	const by =
		rule.period === 'week'
			? WEEKDAYS[weekday(end)]
			: `${monthName(monthOf(end))} ${Number(end.slice(8))}`;
	if (section === 'doToday')
		return end === today ? `${short} more today` : `${short} more by ${by}, do it today`;
	if (spare > 0) return `${short} more by ${by}, ${spare} ${spare === 1 ? 'day' : 'days'} to spare`;
	return end === addDays(today, 1)
		? `${short} more tomorrow`
		: `${short} more by ${by}, next one tomorrow`;
}
