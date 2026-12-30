import { error, fail, redirect } from '@sveltejs/kit';
import { seatHabits } from '#lib/game/card-board.ts';
import { canOpen, complete, firstOpenStep, stepsFor } from '#lib/game/card-draft.ts';
import { CARD_SIZES, isCardSize } from '#lib/game/card-layout.ts';
import { monthName } from '#lib/game/calendar.ts';
import { fillRest } from '#lib/game/random-habits.ts';
import { builderContext, copySource, discard } from '#lib/server/card-builder.ts';
import { saveDraft } from '#lib/server/card-drafts.ts';
import { DEFAULT_HABIT_INPUT, readHabitForm } from '#lib/server/habit-form.ts';
import { addStarter, createHabit, listHabits, unusedStarters } from '#lib/server/habits.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, cookies, params, url }) => {
	const context = await builderContext(locals, cookies, url);
	const { person, db, month, saved, draft, to, forNext } = context;
	// These were steps of their own before M16; they live on the board now.
	if (params.step === 'targets' || params.step === 'rewards') redirect(303, to('board'));
	const step = (['size', 'habits'] as const).find((name) => name === params.step);
	if (!step) error(404, 'Not found');
	const source = await copySource(context);
	// Nothing started yet, but there is a card to copy: begin there.
	if (source && !saved) redirect(303, to());
	if (!canOpen(draft, step)) redirect(303, to(firstOpenStep(draft)));
	const habits = await listHabits(db, person.id);
	const need = draft.size === null ? null : CARD_SIZES[draft.size].habits;
	const starters = step === 'habits' ? await unusedStarters(db, person.id) : [];
	return {
		/** The month "Copy October instead" goes back to. */
		copyFrom: source && monthName(source),
		step,
		steps: stepsFor(draft),
		draft,
		monthName: monthName(month),
		/** Building next month's card (?for=next): the page heading and form actions keep it. */
		forNext,
		keep: forNext ? '&for=next' : '',
		habits,
		/** How many habits the card holds; null until a size is picked. */
		need,
		/** Quick start habits that Fill the rest would add, because the library is too small. */
		fillAdds: Math.min(starters.length, Math.max(0, (need ?? 0) - habits.length)),
		values: DEFAULT_HABIT_INPUT
	};
};

export const actions: Actions = {
	size: async ({ locals, cookies, url, request }) => {
		const { person, db, draft, to } = await builderContext(locals, cookies, url);
		if (!canOpen(draft, 'size')) redirect(303, to(firstOpenStep(draft)));
		const size = Number((await request.formData()).get('size'));
		if (!isCardSize(size)) return fail(400, { message: 'Pick a size.' });
		// A new size needs a new number of habits, so everything after it is open again.
		const sized = draft.size === size ? draft : { ...draft, size, layout: null, completed: [] };
		await saveDraft(db, person.id, complete(sized, 'size'));
		redirect(303, to('habits'));
	},

	habits: async ({ locals, cookies, url, request }) => {
		const { person, db, draft, to } = await builderContext(locals, cookies, url);
		if (!canOpen(draft, 'habits') || draft.size === null) redirect(303, to(firstOpenStep(draft)));

		const ids = (await request.formData())
			.getAll('habitIds')
			.filter((id): id is string => typeof id === 'string');
		const need = CARD_SIZES[draft.size].habits;
		if (ids.length !== need || new Set(ids).size !== need) {
			return fail(400, { message: `Pick exactly ${need} habits.`, selected: ids });
		}
		const mine = new Set((await listHabits(db, person.id)).map((h) => h.id));
		if (ids.some((id) => !mine.has(id))) {
			return fail(400, { message: 'Pick from your habits.', selected: ids });
		}
		await saveDraft(db, person.id, complete(seatHabits(draft, ids, Math.random), 'habits'));
		redirect(303, to('board'));
	},

	/** Ticks random habits next to the ticked ones; nothing is on the card until Continue. */
	fill: async ({ locals, cookies, url, request }) => {
		const { person, db, draft, to } = await builderContext(locals, cookies, url);
		if (!canOpen(draft, 'habits') || draft.size === null) redirect(303, to(firstOpenStep(draft)));
		const ticked = new Set((await request.formData()).getAll('habitIds'));
		const library = await listHabits(db, person.id);
		const { habitIds, starterIds, short } = fillRest({
			need: CARD_SIZES[draft.size].habits,
			picked: library.filter((habit) => ticked.has(habit.id)),
			library,
			starters: await unusedStarters(db, person.id),
			random: Math.random
		});
		for (const starterId of starterIds) {
			const added = await addStarter(db, person.id, starterId);
			if (!added.ok) return fail(400, { message: added.message, selected: habitIds });
			habitIds.push(added.habitId);
		}
		return {
			selected: habitIds,
			message:
				short > 0
					? `Add ${short} more ${short === 1 ? 'habit' : 'habits'} to fill this card.`
					: null
		};
	},

	createHabit: async ({ locals, cookies, url, request }) => {
		const { person, db, draft, to } = await builderContext(locals, cookies, url);
		if (!canOpen(draft, 'habits')) redirect(303, to(firstOpenStep(draft)));
		const values = await readHabitForm(request);
		const result = await createHabit(db, person.id, values);
		if (!result.ok) {
			return fail(400, { values, errors: { [result.field]: result.message } });
		}
		// The new habit joins the picks; there may now be more than the card holds, which the Habits
		// step explains when they continue.
		await saveDraft(db, person.id, {
			...draft,
			habitIds: [...draft.habitIds, result.habit.id],
			completed: ['size']
		});
		return { createdHabitId: result.habit.id };
	},

	discard: async ({ locals, cookies, url }) => discard(await builderContext(locals, cookies, url))
};
