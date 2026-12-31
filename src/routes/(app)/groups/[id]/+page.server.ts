import { error, fail, redirect, type Cookies } from '@sveltejs/kit';
import { requireUser } from '#lib/server/auth/guards.ts';

import { requestClock, requireDb, personOf } from '#lib/server/request.ts';
import { groupFeed, react } from '#lib/server/feed.ts';
import {
	getMembership,
	leaveGroup,
	listMembers,
	nextOwner,
	removeMember,
	resetInvite
} from '#lib/server/groups.ts';
import { goalOrNone } from '#lib/server/team-goal.ts';
import { groupBoard } from '#lib/server/leaderboard.ts';
import type { Actions, PageServerLoad } from './$types';

const UNAVAILABLE = 'Groups are not available right now.';

export const load: PageServerLoad = async ({ locals, cookies, params, url }) => {
	const user = requireUser(locals);
	const db = requireDb(UNAVAILABLE);
	const now = requestClock(cookies);
	const membership = await getMembership(db, user.id, params.id, now);
	if (!membership) error(404, 'Not found');
	const t = url.searchParams.get('tab');
	const tab = t === 'members' || t === 'leaderboard' ? t : 'feed';
	const members = await listMembers(db, params.id);
	// Before the feed, which has the post when this visit is what notices the goal was reached.
	const goal = await goalOrNone(
		db,
		{ id: user.id, timezone: personOf(user).timezone },
		params.id,
		now
	);
	const feed = await groupFeed(db, user.id, params.id, url.searchParams.get('before') ?? undefined);
	const leaderboard = await groupBoard(db, user.id, params.id, now);
	if (!leaderboard || !feed) error(404, 'Not found');
	const heir = nextOwner(members, user.id);
	return {
		group: membership.group,
		isOwner: membership.role === 'owner',
		updated: url.searchParams.get('updated') === '1',
		tab,
		members: members.map(({ userId, displayUsername, avatarIcon, photo, role }) => ({
			userId,
			displayUsername: displayUsername ?? 'Someone',
			avatarIcon,
			photo,
			role
		})),
		inviteLink: membership.inviteCode ? `${url.origin}/join/${membership.inviteCode}` : null,
		// Matches leaveGroup: the first other member by join order inherits.
		nextOwner: heir ? (heir.displayUsername ?? 'Someone') : null,
		// Always loaded: the group page shows both panes side by side at lg.
		leaderboard,
		goal,
		feed,
		now
	};
};

/** The signed-in member and the database; anyone not in the group gets a 404. */
async function requireMember(locals: App.Locals, cookies: Cookies, groupId: string) {
	const user = requireUser(locals);
	const db = requireDb(UNAVAILABLE);
	if (!(await getMembership(db, user.id, groupId, requestClock(cookies)))) error(404, 'Not found');
	return { user, db };
}

export const actions: Actions = {
	react: async ({ locals, request }) => {
		const user = requireUser(locals);
		const db = requireDb(UNAVAILABLE);
		const form = await request.formData();
		const [eventId, icon] = [form.get('eventId'), form.get('icon')];
		if (typeof eventId !== 'string' || typeof icon !== 'string')
			return fail(400, { message: 'Pick a reaction.' });
		const result = await react(db, user.id, eventId, icon);
		if (result === 'notFound') error(404, 'Not found');
		if (result === 'badIcon') return fail(400, { message: 'Pick a reaction.' });
	},
	leave: async ({ locals, cookies, params }) => {
		const { user, db } = await requireMember(locals, cookies, params.id);
		const result = await leaveGroup(db, user.id, params.id, requestClock(cookies));
		if (!result) error(404, 'Not found');
		redirect(303, '/groups');
	},
	remove: async ({ locals, cookies, params, request }) => {
		const { user, db } = await requireMember(locals, cookies, params.id);
		const memberId = (await request.formData()).get('userId');
		const now = requestClock(cookies);
		if (
			typeof memberId !== 'string' ||
			!(await removeMember(db, user.id, params.id, memberId, now))
		)
			error(404, 'Not found');
		redirect(303, `/groups/${params.id}?tab=members`);
	},
	reset: async ({ locals, cookies, params }) => {
		const { user, db } = await requireMember(locals, cookies, params.id);
		if (!(await resetInvite(db, user.id, params.id, requestClock(cookies))))
			error(404, 'Not found');
		redirect(303, `/groups/${params.id}?tab=members`);
	}
};
