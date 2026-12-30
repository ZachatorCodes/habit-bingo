import { fail, redirect } from '@sveltejs/kit';
import {
	placeHabit,
	shuffleBoard,
	startFresh,
	squareAt,
	swapSquares
} from '#lib/game/card-board.ts';
import {
	boardSquares,
	readTarget,
	startingTarget,
	stepsFor,
	type CardDraft
} from '#lib/game/card-draft.ts';
import { CARD_SIZES } from '#lib/game/card-layout.ts';
import { daysLeftInMonth, monthName } from '#lib/game/calendar.ts';
import { surpriseHabit } from '#lib/game/random-habits.ts';
import {
	builderContext,
	copySource,
	discard,
	openBoard,
	type BuilderContext
} from '#lib/server/card-builder.ts';
import { changeDraft, discardDraft, saveDraft } from '#lib/server/card-drafts.ts';
import { validateRewards } from '#lib/server/card-plan.ts';
import { startCard, updateCard } from '#lib/server/cards.ts';
import { getCheckIns } from '#lib/server/check-ins.ts';
import { DEFAULT_HABIT_INPUT, readHabitForm } from '#lib/server/habit-form.ts';
import { addStarter, createHabit, unusedStarters } from '#lib/server/habits.ts';
import { formText, readForm } from '#lib/server/request.ts';
import type { Actions, PageServerLoad } from './$types';

const CHANGED = 'Your board changed. Try again.';
const NO_HABITS = 'You have no other habits. Add a new one.';
const REWARDS = ['bingo', 'sixty', 'blackout'] as const;

/** Check-ins on the card being edited, by habit id; '' holds those of deleted habits. */
async function loggedCounts({ db, card }: BuilderContext): Promise<Map<string, number>> {
	const logged = new Map<string, number>();
	if (!card) return logged;
	const checkIns = await getCheckIns(db, card.id);
	for (const square of card.squares) {
		if (square.isCenter) continue;
		const counts = [...(checkIns.get(square.id)?.values() ?? [])];
		const id = square.habitId ?? '';
		logged.set(id, (logged.get(id) ?? 0) + counts.reduce((sum, count) => sum + count, 0));
	}
	return logged;
}

/** Changes the saved board. `change` returns null when the page it was sent from is out of date. */
async function changeBoard(
	{ db, person, month }: BuilderContext,
	change: (draft: CardDraft) => CardDraft | null
) {
	const saved = await changeDraft(db, person.id, month, change);
	return saved ? null : fail(400, { message: CHANGED });
}

/** Puts a habit in the square the form names. */
const placeIn = (ref: string, habitId: string) => (draft: CardDraft) => {
	const position = squareAt(draft, ref);
	return position === null ? null : placeHabit(draft, position, habitId);
};

export const load: PageServerLoad = async ({ locals, cookies, url }) => {
	const context = await builderContext(locals, cookies, url);
	const { db, person, month, forNext } = context;
	const { draft, size, library, habits, kept, startDate, gaps } = await openBoard(context);
	const editing = draft.cardId !== null;
	const [logged, starters, source] = await Promise.all([
		loggedCounts(context),
		unusedStarters(db, person.id),
		copySource(context)
	]);
	const squares = boardSquares(draft, habits, kept, startDate);
	const onBoard = new Set(draft.habitIds);
	const choices = [...habits.values()].filter((habit) => !onBoard.has(habit.id));
	const asked = Number(url.searchParams.get('square') ?? NaN);
	return {
		monthName: monthName(month),
		forNext,
		/** Added to form actions, so they stay on next month's card. */
		keep: forNext ? '&for=next' : '',
		editing,
		/** Set when the board began as a copy: the month it came from. */
		copiedFrom: draft.copiedFrom && monthName(draft.copiedFrom),
		/** The month "Copy October instead" goes back to. */
		copyFrom: source && monthName(source),
		steps: stepsFor(draft),
		size,
		sixtyThreshold: CARD_SIZES[size].sixtyThreshold,
		squares,
		selected: squares[asked] ? asked : null,
		choices,
		/** What Surprise me would do: pick from the library, add a Quick start habit, or nothing. */
		surprise: library.some((habit) => !onBoard.has(habit.id))
			? ('library' as const)
			: starters.length
				? ('starter' as const)
				: null,
		rewards: draft.rewards,
		rewardsMissing: gaps.rewards.length > 0,
		/** Set when the days left shortened a target on a new card. */
		daysLeft:
			!editing && squares.some((s) => s?.habit && s.normal !== null)
				? daysLeftInMonth(startDate)
				: null,
		logged: Object.fromEntries(logged),
		/** Check-ins that saving would delete. */
		losing: [...logged].reduce((sum, [id, count]) => sum + (onBoard.has(id) ? 0 : count), 0),
		values: DEFAULT_HABIT_INPUT
	};
};

export const actions: Actions = {
	swap: async ({ locals, cookies, url, request }) => {
		const context = await builderContext(locals, cookies, url);
		const text = await readForm(request);
		const [from, to] = [text('from'), text('to')];
		// Choosing the chosen square again lets go of it.
		if (from === to) return;
		return (
			(await changeBoard(context, (draft) => {
				const [a, b] = [squareAt(draft, from), squareAt(draft, to)];
				return a === null || b === null ? null : swapSquares(draft, a, b);
			})) ?? undefined
		);
	},

	place: async ({ locals, cookies, url, request }) => {
		const context = await builderContext(locals, cookies, url);
		const { habits } = await openBoard(context);
		const text = await readForm(request);
		const habit = habits.get(text('habitId'));
		if (!habit) return fail(400, { message: 'Pick from your habits.' });
		return (
			(await changeBoard(context, placeIn(text('square'), habit.id))) ?? { placed: habit.name }
		);
	},

	surprise: async ({ locals, cookies, url, request }) => {
		const context = await builderContext(locals, cookies, url);
		const { db, person } = context;
		const { draft, library, habits } = await openBoard(context);
		const square = (await readForm(request))('square');
		const position = squareAt(draft, square);
		if (position === null) return fail(400, { message: CHANGED });
		// The habit about to leave doesn't count toward its category.
		const staying = draft.habitIds.filter((id) => id !== draft.layout![position]);
		const categories = staying.map((id) => habits.get(id)!.category);
		// The library only: an archived habit still on the started card is never brought back at random.
		const choices = library.filter((habit) => !draft.habitIds.includes(habit.id));
		let id = surpriseHabit(choices, categories, Math.random);
		let name = habits.get(id ?? '')?.name;
		if (id === null) {
			const starters = await unusedStarters(db, person.id);
			const starterId = surpriseHabit(starters, categories, Math.random);
			if (starterId === null) return fail(400, { message: NO_HABITS });
			const added = await addStarter(db, person.id, starterId);
			if (!added.ok) return fail(400, { message: added.message });
			id = added.habitId;
			name = starters.find((starter) => starter.id === starterId)!.name;
		}
		return (await changeBoard(context, placeIn(square, id))) ?? { placed: name };
	},

	createHabit: async ({ locals, cookies, url, request }) => {
		const context = await builderContext(locals, cookies, url);
		const { db, person, draft } = context;
		const square = formText(await request.clone().formData(), 'square');
		// Checked first, so a refused square doesn't leave a new habit behind.
		if (squareAt(draft, square) === null) return fail(400, { message: CHANGED });
		const values = await readHabitForm(request);
		const result = await createHabit(db, person.id, values);
		if (!result.ok) {
			return fail(400, { at: square, values, errors: { [result.field]: result.message } });
		}
		const refused = await changeBoard(context, placeIn(square, result.habit.id));
		if (!refused) return { placed: result.habit.name };
		return fail(400, {
			message: `Your board changed. ${result.habit.name} is in your habits now.`
		});
	},

	target: async ({ locals, cookies, url, request }) => {
		const context = await builderContext(locals, cookies, url);
		const { draft, habits, kept, startDate } = await openBoard(context);
		const text = await readForm(request);
		const position = squareAt(draft, text('square'));
		const habit = position === null ? undefined : habits.get(draft.layout![position] ?? '');
		if (position === null || !habit) return fail(400, { message: CHANGED });
		const typed = text('reset') ? '' : text('target');
		const result = readTarget(typed, habit, startingTarget(habit, kept, startDate));
		if (!result.ok)
			return fail(400, { at: text('square'), targetError: result.message, target: typed });
		return (
			(await changeBoard(context, (saved) => {
				// The habit may have moved since; the target follows it, as long as it is on the board.
				if (!saved.habitIds.includes(habit.id)) return null;
				const targets = { ...saved.targets };
				if (result.target === null) delete targets[habit.id];
				else targets[habit.id] = result.target;
				return { ...saved, targets };
			})) ?? { targetSet: true }
		);
	},

	rewards: async ({ locals, cookies, url, request }) => {
		const context = await builderContext(locals, cookies, url);
		const text = await readForm(request);
		const typed = { bingo: text('bingo'), sixty: text('sixty'), blackout: text('blackout') };
		const result = validateRewards(typed);
		if (!result.ok) {
			return fail(400, {
				rewardErrors: { [result.field]: result.message },
				rewardValues: typed
			});
		}
		return (
			(await changeBoard(context, (draft) => ({ ...draft, rewards: result.value }))) ?? {
				rewards: true
			}
		);
	},

	shuffle: async ({ locals, cookies, url }) => {
		const context = await builderContext(locals, cookies, url);
		await openBoard(context);
		return (
			(await changeBoard(context, (draft) => shuffleBoard(draft, Math.random))) ?? {
				shuffled: true
			}
		);
	},

	fresh: async ({ locals, cookies, url }) => {
		const { db, person, draft, to } = await builderContext(locals, cookies, url);
		if (draft.cardId) redirect(303, to('board'));
		await saveDraft(db, person.id, startFresh(draft));
		redirect(303, to('size'));
	},

	start: async ({ locals, cookies, url, request }) => {
		const context = await builderContext(locals, cookies, url);
		const { db, person, now, forNext } = context;
		const board = await openBoard(context);
		const { draft, size } = board;
		// The reward fields sit in the same form, so rewards typed but not saved still count.
		const form = await request.formData();
		const typed = Object.fromEntries(
			REWARDS.map((key) => [key, form.has(key) ? formText(form, key) : draft.rewards[key]])
		) as CardDraft['rewards'];

		// Saved even when something else is missing, so typed rewards are never lost.
		if (REWARDS.every((key) => typed[key].trim().length <= 80))
			await changeDraft(db, person.id, draft.month, (saved) => ({ ...saved, rewards: typed }));

		const empty = board.gaps.squares;
		if (empty.length > 0) {
			return fail(400, {
				message: `Pick a habit for ${empty.length} ${empty.length === 1 ? 'square' : 'squares'}.`,
				square: empty[0],
				rewardValues: typed
			});
		}
		const rewards = validateRewards(typed);
		if (!rewards.ok) {
			const missing = REWARDS.filter((key) => !typed[key].trim());
			return fail(400, {
				rewardErrors: Object.fromEntries(
					[...missing, rewards.field].map((key) => [key, rewards.message])
				),
				rewardValues: typed
			});
		}

		const plan = {
			habitIds: draft.habitIds,
			targets: draft.targets,
			rewards: rewards.value,
			layout: draft.layout!
		};
		const result = draft.cardId
			? await updateCard(db, person, draft.cardId, plan, now)
			: await startCard(db, person, { size, month: draft.month, ...plan }, now);
		if (result.ok) {
			await discardDraft(db, person.id, draft.month);
			redirect(
				303,
				draft.cardId ? '/card?saved=1' : forNext ? '/card?planned=1' : '/card?started=1'
			);
		}
		if (result.field === 'locked') {
			await discardDraft(db, person.id, draft.month);
			redirect(303, '/card?locked=1');
		}
		if (result.field === 'exists') redirect(303, '/card');
		// A habit archived this very moment: the page now shows its square empty.
		return fail(400, {
			message:
				result.field === 'habits'
					? 'A habit is no longer available. Pick another.'
					: result.message,
			square: undefined,
			rewardValues: typed
		});
	},

	discard: async ({ locals, cookies, url }) => discard(await builderContext(locals, cookies, url))
};
