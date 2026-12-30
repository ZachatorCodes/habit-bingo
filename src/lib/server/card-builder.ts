// What every card builder route needs: who is building, which month's card, and its draft.
import { redirect, type Cookies } from '@sveltejs/kit';
import { gaps, seatHabits, withoutMissing } from '#lib/game/card-board.ts';
import {
	canOpen,
	firstOpenStep,
	keptSquares,
	startDateOf,
	type PickedHabit,
	type Step
} from '#lib/game/card-draft.ts';
import { CARD_SIZES } from '#lib/game/card-layout.ts';
import { nextMonth } from '#lib/game/calendar.ts';
import { canBuildNextMonth } from '#lib/game/next-month.ts';
import { requireUser } from '#lib/server/auth/guards.ts';
import { changeDraft, discardDraft, getDraft } from '#lib/server/card-drafts.ts';
import { currentMonth, editBlocked, getCard } from '#lib/server/cards.ts';
import { localDate } from '#lib/server/clock.ts';
import { listHabits } from '#lib/server/habits.ts';
import { personOf, requestClock, requireDb } from '#lib/server/request.ts';

/**
 * The person, their database and the draft for the card being built — this month's, or next
 * month's with `?for=next` (only in this month's last 7 days) — or a redirect when a card already
 * exists. `to(step)` is a builder URL that keeps `for=next`.
 */
export async function builderContext(locals: App.Locals, cookies: Cookies, url: URL) {
	const user = requireUser(locals);
	const db = requireDb('The card builder is not available right now.');
	const person = { id: user.id, ...personOf(user) };
	const now = requestClock(cookies);
	const current = currentMonth(person, now);
	const forNext = url.searchParams.get('for') === 'next';
	if (forNext && !canBuildNextMonth(localDate(now, person.timezone))) redirect(303, '/card');
	const month = forNext ? nextMonth(current) : current;
	const to = (step?: Step) => `/card/build${step ? `/${step}` : ''}${forNext ? '?for=next' : ''}`;
	const [card, draft] = await Promise.all([
		getCard(db, person.id, month),
		getDraft(db, person.id, month, current)
	]);
	// An edit draft outlives its window: drop it rather than let people redo steps that cannot save.
	if (editBlocked(draft.cardId, card, now)) {
		await discardDraft(db, person.id, draft.month);
		redirect(303, '/card?locked=1');
	}
	// A card for this month can only be changed through a draft that is editing it.
	if (card && draft.cardId !== card.id) redirect(303, '/card');
	return { person, db, month, card, draft, now, forNext, to };
}

export type BuilderContext = Awaited<ReturnType<typeof builderContext>>;

/**
 * The draft with a board to show, and the habits that can go on it: the person's active habits, and
 * those already on the card being edited, which stay as they are even when archived since. A habit
 * that can no longer be used leaves its square empty.
 */
export async function openBoard({ person, db, month, card, draft, now, to }: BuilderContext) {
	if (!canOpen(draft, 'board')) redirect(303, to(firstOpenStep(draft)));
	const kept = keptSquares(card);
	const library = await listHabits(db, person.id);
	const habits = new Map<string, PickedHabit>([...library.map((h) => [h.id, h] as const), ...kept]);
	const usable = new Set(habits.keys());
	const ready = await changeDraft(db, person.id, month, (saved) => {
		if (saved.size === null) return null;
		const seated =
			saved.layout?.length === CARD_SIZES[saved.size].squares
				? saved
				: seatHabits(saved, saved.habitIds, Math.random);
		return withoutMissing(seated, usable);
	});
	if (!ready?.size) redirect(303, to());
	return {
		draft: ready,
		size: ready.size,
		habits,
		kept,
		startDate: startDateOf(localDate(now, person.timezone), card, ready),
		gaps: gaps(ready)
	};
}

/** Forgets the draft: "Cancel editing" and "Start over". */
export async function discard({ person, db, draft, to }: BuilderContext): Promise<never> {
	await discardDraft(db, person.id, draft.month);
	redirect(303, draft.cardId ? '/card' : to());
}
