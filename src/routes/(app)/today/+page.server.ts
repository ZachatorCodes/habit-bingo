import { error, fail, redirect } from '@sveltejs/kit';
import { backfillDates, backfillMonths } from '#lib/game/backfill.ts';
import { monthName, monthOf } from '#lib/game/calendar.ts';
import { CARD_SIZES } from '#lib/game/card-layout.ts';
import { nudges } from '#lib/game/nudges.ts';
import { nudgeSquares, todayRows } from '#lib/game/today.ts';
import { requireUser } from '#lib/server/auth/guards.ts';
import { getCard, type Card } from '#lib/server/cards.ts';
import { cardView } from '#lib/server/card-view.ts';
import { getCheckIns, logCheckIn, MAX_COUNT } from '#lib/server/check-ins.ts';
import { localDate, localHour } from '#lib/server/clock.ts';
import { friendsToday } from '#lib/server/friends.ts';
import { log } from '#lib/server/log.ts';
import type { Db } from '#lib/server/db/client.ts';
import { personOf, readForm, requestClock, requireDb } from '#lib/server/request.ts';
import { finalizeMonths, markSeen, newestUnseen } from '#lib/server/month-results.ts';
import type { Actions, PageServerLoad } from './$types';

const UNAVAILABLE = 'Today is not available right now.';

export const load: PageServerLoad = async ({ locals, cookies, url }) => {
	const user = requireUser(locals);
	const db = requireDb(UNAVAILABLE);
	const timezone = personOf(user).timezone;
	const now = requestClock(cookies);
	const today = localDate(now, timezone);
	const month = monthOf(today);
	// Friends never keep a person from their own habits (M18).
	const friends = friendsToday(db, user.id, now).catch((e: unknown) => {
		log({ level: 'error', source: 'friends', message: e instanceof Error ? e.message : String(e) });
		return [];
	});
	// This month's card, and on the 1st–3rd last month's too, for its last days (spec §3.8).
	const cards = (
		await Promise.all(backfillMonths(today).map((m) => getCard(db, user.id, m)))
	).filter((c): c is Card => c !== null);
	// A finished month's recap waits behind a banner until it is opened or dismissed (spec §4.11).
	await finalizeMonths(db, user.id, today);
	const unseen = await newestUnseen(db, user.id);
	const view = await dayView(db, user.id, cards, today, url.searchParams.get('day'));
	return {
		name: user.name,
		hour: localHour(now, timezone),
		monthName: monthName(month),
		buildCard: !cards.some((c) => c.month === month),
		recap: unseen && { month: unseen.month, monthName: monthName(unseen.month) },
		// The row is about today, so it is left out while an earlier day is picked.
		friends: view.keep ? [] : await friends,
		...view
	};
};

/** The habits, board and Heads up for the day asked for, or for the newest day that can be logged. */
async function dayView(db: Db, userId: string, cards: Card[], today: string, asked: string | null) {
	const days = cards.flatMap((c) => backfillDates(today, c.startDate));
	if (days.length === 0) return { left: null, card: null, board: null, keep: '' };
	// Only the backfill window can be logged; anything else shows the newest day.
	const day = asked && days.includes(asked) ? asked : days[0];
	const card = cards.find((c) => c.month === monthOf(day))!;
	const checkIns = await getCheckIns(db, card.id);

	const board = await cardView(db, userId, card, today, checkIns);
	const counting = board.squares.map((square) => square.counting);
	const sections = todayRows(card, checkIns, day, today, MAX_COUNT, counting);
	// The summary is about today, whichever day is viewed.
	const current = cards.find((c) => c.month === monthOf(today));
	const left =
		current &&
		todayRows(
			current,
			current === card ? checkIns : await getCheckIns(db, current.id),
			today,
			today,
			MAX_COUNT,
			[]
		).doToday.length;
	// Heads up (spec §4.8): only on today's view of this month's card.
	const headsUp =
		day === today
			? nudges({
					size: card.size,
					span: card,
					today,
					squares: nudgeSquares(card.squares, board.squares, checkIns),
					rewards: card.rewards,
					nextMonthName: board.nextMonthName
				})
			: [];
	return {
		/** Habits still to do today; null without a card for this month. */
		left: left ?? null,
		headsUp,
		board: { squares: board.squares, score: board.score, size: card.size },
		card: {
			id: card.id,
			today,
			day,
			days,
			sections,
			// The card's score, so a log that completes a line can celebrate here too (spec §4.7).
			score: board.score,
			rewards: card.rewards,
			sixtyThreshold: CARD_SIZES[card.size].sixtyThreshold
		},
		/** The page's own query, carried through the log/unlog actions. */
		keep: day === days[0] ? '' : `&day=${day}`
	};
}

async function change(
	{ locals, cookies, request, url }: Parameters<Actions[string]>[0],
	delta: 1 | -1
) {
	const user = requireUser(locals);
	const field = await readForm(request);
	const result = await logCheckIn(
		requireDb(UNAVAILABLE),
		{ id: user.id, timezone: personOf(user).timezone },
		field('squareId'),
		field('date'),
		delta,
		requestClock(cookies)
	);
	if (result === null) error(404, 'Not found');
	if (!result.ok) return fail(400, { message: result.message });
	// Back to the day being logged, so a refresh doesn't post again.
	const day = url.searchParams.get('day');
	redirect(303, day ? `/today?day=${encodeURIComponent(day)}` : '/today');
}

export const actions: Actions = {
	log: (event) => change(event, 1),
	unlog: (event) => change(event, -1),
	dismissRecap: async ({ locals, cookies, request, url }) => {
		const user = requireUser(locals);
		const month = (await request.formData()).get('month');
		if (typeof month === 'string') {
			await markSeen(requireDb(UNAVAILABLE), user.id, month, requestClock(cookies));
		}
		const day = url.searchParams.get('day');
		redirect(303, day ? `/today?day=${encodeURIComponent(day)}` : '/today');
	}
};
