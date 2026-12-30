// Card-builder progress, saved after every step so closing the tab loses nothing. One draft per
// person; a draft from another month is forgotten, since the month decides which card it builds.
import { and, eq, lt, sql } from 'drizzle-orm';
import { emptyDraft, parseDraft, type CardDraft } from '#lib/game/card-draft.ts';
import type { Card } from '#lib/server/cards.ts';
import type { Db } from '#lib/server/db/client.ts';
import { cardDraft } from '#lib/server/db/schema.ts';

/** `getDraft`, or null when nothing is saved for the month. */
export async function findDraft(
	db: Db,
	userId: string,
	month: string,
	currentMonth = month
): Promise<CardDraft | null> {
	await db
		.delete(cardDraft)
		.where(and(eq(cardDraft.userId, userId), lt(cardDraft.month, currentMonth)));
	const [row] = await db
		.select()
		.from(cardDraft)
		.where(and(eq(cardDraft.userId, userId), eq(cardDraft.month, month)));
	if (!row) return null;
	const parsed = parseDraft(row.data);
	if (parsed && parsed.month === month) return parsed;
	await discardDraft(db, userId, month);
	return null;
}

/**
 * The draft for `month`. Drafts for months before `currentMonth` (the person's own month; the
 * target month unless building next month's card) are forgotten.
 */
export async function getDraft(
	db: Db,
	userId: string,
	month: string,
	currentMonth = month
): Promise<CardDraft> {
	return (await findDraft(db, userId, month, currentMonth)) ?? emptyDraft(month);
}

export async function saveDraft(db: Db, userId: string, draft: CardDraft): Promise<void> {
	const values = { month: draft.month, data: draft, updatedAt: new Date() };
	await db
		.insert(cardDraft)
		.values({ userId, ...values })
		.onConflictDoUpdate({ target: [cardDraft.userId, cardDraft.month], set: values });
}

export async function discardDraft(db: Db, userId: string, month: string): Promise<void> {
	await db.delete(cardDraft).where(and(eq(cardDraft.userId, userId), eq(cardDraft.month, month)));
}

/**
 * Reads, changes and saves the draft under a per-person lock, so two quick changes both count.
 * Null when there is no draft or `change` refuses it.
 */
export async function changeDraft(
	db: Db,
	userId: string,
	month: string,
	change: (draft: CardDraft) => CardDraft | null
): Promise<CardDraft | null> {
	return db.transaction(async (tx) => {
		await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'draft:' + userId}))`);
		const [row] = await tx
			.select()
			.from(cardDraft)
			.where(and(eq(cardDraft.userId, userId), eq(cardDraft.month, month)));
		const draft = parseDraft(row?.data);
		const next = draft && change(draft);
		if (next && next !== draft) await saveDraft(tx, userId, next);
		return next;
	});
}

/**
 * An editing draft that holds a started card as it is. Targets need no override: a habit already on
 * the card keeps its own. A deleted habit leaves its square empty.
 */
export function draftFromCard(card: Card): CardDraft {
	const layout = card.squares.map((s) => (s.isCenter ? null : s.habitId));
	return {
		...emptyDraft(card.month),
		cardId: card.id,
		size: card.size,
		habitIds: layout.filter((id) => id !== null),
		rewards: { ...card.rewards },
		layout
	};
}
