import { error, fail } from '@sveltejs/kit';
import { requireUser } from '#lib/server/auth/guards.ts';
import { react } from '#lib/server/feed.ts';
import { friendDay } from '#lib/server/friends.ts';
import { readForm, requestClock, requireDb } from '#lib/server/request.ts';
import type { Actions, PageServerLoad } from './$types';

const UNAVAILABLE = 'Today is not available right now.';

/** What a friend did today (M18): its own page, and the pop-up Today opens over itself. */
export const load: PageServerLoad = async ({ locals, cookies, params }) => {
	const user = requireUser(locals);
	const now = requestClock(cookies);
	const friend = await friendDay(requireDb(UNAVAILABLE), user.id, params.userId, now);
	if (!friend) error(404, 'Not found');
	return { friend };
};

export const actions: Actions = {
	react: async ({ locals, request }) => {
		const user = requireUser(locals);
		const field = await readForm(request);
		const result = await react(requireDb(UNAVAILABLE), user.id, field('eventId'), field('icon'));
		// The friend can undo a check-in while their day is open here.
		if (result === 'notFound') return fail(404, { message: 'That post is no longer there.' });
		if (result === 'badIcon') return fail(400, { message: 'Pick a reaction.' });
	}
};
