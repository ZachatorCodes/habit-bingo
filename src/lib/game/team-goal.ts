// A group's shared goal for a month: how many check-ins to reach together. Pure.
import { addDays, daysInMonth, daysLeftInMonth, lastDayOf } from './calendar.ts';

/** What each member brings to a goal that has no last month to go by. */
const EACH = 10;

/** The goal for a normal month: last month and 10% more, up to the next 10, never under 10 each. */
export function goalFrom(lastMonth: number, members: number): number {
	return Math.max(Math.ceil((lastMonth * 11) / 100) * 10, members * EACH);
}

/** What one member brings in the month their group is created: 10, shrunk to the days left. */
export function starterShare(month: string, joined: string): number {
	const first = `${month}-01`;
	const last = lastDayOf(month);
	// Their own date can be a month off from the viewer's.
	const from = joined < first ? first : joined > last ? last : joined;
	return Math.ceil((EACH * daysLeftInMonth(from)) / daysInMonth(month));
}

/** The first date that counts for someone: the day they joined, or the day after they last left. */
export function countsFrom(joined: string, leftOn: string | null): string {
	const back = leftOn && addDays(leftOn, 1);
	return back && back > joined ? back : joined;
}
