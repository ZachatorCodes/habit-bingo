import { monthName, monthOf, nextMonth } from '#lib/game/calendar.ts';
import { rankRows } from '#lib/game/leaderboard.ts';
import type { CardScore } from '#lib/game/score.ts';
import { cardView, type ViewSquare } from '#lib/server/card-view.ts';
import { getCard, getCards } from '#lib/server/cards.ts';
import { getCheckIns } from '#lib/server/check-ins.ts';
import { localDate } from '#lib/server/clock.ts';
import type { Db } from '#lib/server/db/client.ts';
import { getMembership, listMembers } from '#lib/server/groups.ts';

export type BoardRow = {
	userId: string;
	displayUsername: string;
	avatarIcon: string;
	/** The address of their photo, shown instead of the icon. */
	photo: string | null;
	/** % complete on this month's card; null without a card. */
	percent: number | null;
	lines: number | null;
	rank: number | null;
	isViewer: boolean;
};

type Member = Awaited<ReturnType<typeof listMembers>>[number];

const todayOf = (member: Member, now: Date) => localDate(now, member.timezone ?? 'UTC');

/** Each member's score on their own local date, null without a card. Loads every card at once. */
async function scores(
	db: Db,
	members: Member[],
	now: Date
): Promise<Map<string, CardScore | null>> {
	const months = [...new Set(members.map((m) => monthOf(todayOf(m, now))))];
	// The next month's card decides the center square.
	const cards = await getCards(
		db,
		members.map((m) => m.userId),
		[...new Set([...months, ...months.map(nextMonth)])]
	);
	const cardOf = (m: Member, month: string) => cards.get(`${m.userId}:${month}`) ?? null;
	const current = members.map((m) => cardOf(m, monthOf(todayOf(m, now))));
	const checkIns = await getCheckIns(
		db,
		current.flatMap((c) => c?.id ?? [])
	);
	return new Map(
		await Promise.all(
			members.map(async (m, i) => {
				const card = current[i];
				if (!card) return [m.userId, null] as const;
				const nextCard = cardOf(m, nextMonth(card.month));
				const view = await cardView(db, m.userId, card, todayOf(m, now), { checkIns, nextCard });
				return [m.userId, view.score] as const;
			})
		)
	);
}

/**
 * The group's leaderboard for this month, as the viewer sees it. Each member is scored on their own
 * local date (spec: % complete, then lines, then name).
 */
export async function groupBoard(
	db: Db,
	viewerId: string,
	groupId: string,
	now: Date
): Promise<{ rows: BoardRow[] } | null> {
	if (!(await getMembership(db, viewerId, groupId, now))) return null;
	const members = await listMembers(db, groupId);
	if (!members.some((m) => m.userId === viewerId)) return null;
	const scored = await scores(db, members, now);
	const rows = members.map((m) => {
		const score = scored.get(m.userId);
		return {
			userId: m.userId,
			displayUsername: m.displayUsername ?? 'Someone',
			avatarIcon: m.avatarIcon,
			photo: m.photo,
			percent: score?.percent ?? null,
			lines: score ? score.lines.length : null,
			isViewer: m.userId === viewerId
		};
	});
	return { rows: rankRows(rows) };
}

/** A member's current card for the viewer: private habits show as a lock icon without
 * their type, and there are no ids, links or rewards. */
export async function memberCard(
	db: Db,
	viewerId: string,
	groupId: string,
	memberId: string,
	now: Date
): Promise<{
	member: { displayUsername: string; avatarIcon: string; photo: string | null };
	monthName: string;
	card: { size: number; squares: ViewSquare[]; score: CardScore } | null;
} | null> {
	if (!(await getMembership(db, viewerId, groupId, now))) return null;
	const member = (await listMembers(db, groupId)).find((m) => m.userId === memberId);
	if (!member) return null;
	const today = todayOf(member, now);
	const month = monthOf(today);
	const card = await getCard(db, memberId, month);
	let shown = null;
	if (card) {
		const view = await cardView(db, memberId, card, today);
		const privateIds = new Set(
			card.squares.filter((s) => !s.isCenter && s.isPrivate).map((s) => s.id)
		);
		const squares = view.squares.map((square) => {
			const { id, link, category, ...rest } = square;
			void link;
			if (id && privateIds.has(id)) return { ...rest, icon: 'lock' as const, name: 'Private' };
			return category ? { ...rest, category } : rest;
		});
		shown = { size: card.size, squares, score: view.score };
	}
	return {
		member: {
			displayUsername: member.displayUsername ?? 'Someone',
			avatarIcon: member.avatarIcon,
			photo: member.photo
		},
		monthName: monthName(month),
		card: shown
	};
}
