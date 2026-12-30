import { redirect } from '@sveltejs/kit';
import { nextMonth } from '#lib/game/calendar.ts';
import { canBuildNextMonth } from '#lib/game/next-month.ts';
import { requireUser } from '#lib/server/auth/guards.ts';
import { currentMonth, getCard, lastCardBefore } from '#lib/server/cards.ts';
import { copyCard } from '#lib/game/card-board.ts';
import { emptyDraft, firstOpenStep } from '#lib/game/card-draft.ts';
import { findDraft, saveDraft } from '#lib/server/card-drafts.ts';
import { localDate } from '#lib/server/clock.ts';
import { listHabits } from '#lib/server/habits.ts';
import { personOf, requestClock, requireDb } from '#lib/server/request.ts';
import type { PageServerLoad } from './$types';

/**
 * Where building begins, for this month's card or (`?for=next`) next month's: the first unfinished
 * step, or the board as a copy of the last card when nothing is started.
 */
export const load: PageServerLoad = async ({ locals, cookies, url }) => {
	const user = requireUser(locals);
	const db = requireDb('The card builder is not available right now.');
	const timezone = personOf(user).timezone;
	const now = requestClock(cookies);
	const current = currentMonth({ timezone }, now);
	const forNext = url.searchParams.get('for') === 'next';
	if (forNext && !canBuildNextMonth(localDate(now, timezone))) redirect(303, '/card');
	const month = forNext ? nextMonth(current) : current;
	const [card, saved] = await Promise.all([
		getCard(db, user.id, month),
		findDraft(db, user.id, month, current)
	]);
	if (card && saved?.cardId !== card.id) redirect(303, forNext ? '/card/next' : '/card');
	let draft = saved ?? emptyDraft(month);
	const last = saved ? null : await lastCardBefore(db, user.id, month);
	if (last) {
		const active = await listHabits(db, user.id);
		draft = copyCard(last, month, new Set(active.map((habit) => habit.id)));
		await saveDraft(db, user.id, draft);
	}
	redirect(303, `/card/build/${firstOpenStep(draft)}${forNext ? '?for=next' : ''}`);
};
