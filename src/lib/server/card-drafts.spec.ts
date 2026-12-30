import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '#lib/server/db/client.ts';
import type { Card } from '#lib/server/cards.ts';
import { cardDraft, user } from '#lib/server/db/schema.ts';
import { createTestDb } from '#lib/server/db/test-db.ts';
import { swapSquares } from '#lib/game/card-board.ts';
import { emptyDraft } from '#lib/game/card-draft.ts';
import { changeDraft, discardDraft, draftFromCard, getDraft, saveDraft } from './card-drafts';

let db: Db;
let userId: string;

beforeEach(async () => {
	db = await createTestDb();
	userId = crypto.randomUUID();
	await db.insert(user).values({
		id: userId,
		name: 'Someone',
		email: `${userId}@users.invalid`,
		username: `u_${userId.slice(0, 8)}`,
		displayUsername: `u_${userId.slice(0, 8)}`
	});
});

describe('card drafts', () => {
	it('starts empty and saves progress', async () => {
		expect(await getDraft(db, userId, '2026-10')).toEqual(emptyDraft('2026-10'));
		const draft = { ...emptyDraft('2026-10'), size: 3 as const, completed: ['size' as const] };
		await saveDraft(db, userId, draft);
		expect(await getDraft(db, userId, '2026-10')).toEqual(draft);
		const next = { ...draft, habitIds: ['a', 'b'] };
		await saveDraft(db, userId, next);
		expect(await getDraft(db, userId, '2026-10')).toEqual(next);
		await discardDraft(db, userId, '2026-10');
		expect(await getDraft(db, userId, '2026-10')).toEqual(emptyDraft('2026-10'));
	});

	it('forgets a draft from another month', async () => {
		await saveDraft(db, userId, { ...emptyDraft('2026-09'), size: 5 });
		expect(await getDraft(db, userId, '2026-10')).toEqual(emptyDraft('2026-10'));
		expect(await db.select().from(cardDraft).where(eq(cardDraft.userId, userId))).toHaveLength(0);
	});

	it('keeps one draft per month', async () => {
		const october = { ...emptyDraft('2026-10'), cardId: 'card-oct', habitIds: ['a'] };
		const november = { ...emptyDraft('2026-11'), size: 5 as const };
		await saveDraft(db, userId, october);
		await saveDraft(db, userId, november);
		expect(await getDraft(db, userId, '2026-10')).toEqual(october);
		expect(await getDraft(db, userId, '2026-11', '2026-10')).toEqual(november);
		await discardDraft(db, userId, '2026-11');
		expect(await getDraft(db, userId, '2026-10')).toEqual(october);
		expect(await getDraft(db, userId, '2026-11', '2026-10')).toEqual(emptyDraft('2026-11'));
	});

	it('forgets drafts for months before the current one', async () => {
		await saveDraft(db, userId, { ...emptyDraft('2026-09'), size: 3 });
		await saveDraft(db, userId, { ...emptyDraft('2026-10'), size: 5 });
		expect(await getDraft(db, userId, '2026-11', '2026-10')).toEqual(emptyDraft('2026-11'));
		const months = await db.select({ month: cardDraft.month }).from(cardDraft);
		expect(months).toEqual([{ month: '2026-10' }]);
	});

	it('forgets a draft that no longer parses', async () => {
		await db.insert(cardDraft).values({ userId, month: '2026-10', data: { size: 7, nonsense: 1 } });
		expect(await getDraft(db, userId, '2026-10')).toEqual(emptyDraft('2026-10'));
		expect(await db.select().from(cardDraft).where(eq(cardDraft.userId, userId))).toHaveLength(0);
	});

	it('draftFromCard round-trips a card into a complete editing draft', () => {
		const rule = { direction: 'atLeast', period: 'month', countMode: 'days' } as const;
		const square = (position: number, habitId: string, target: number) => ({
			id: `s${position}`,
			position,
			isCenter: false as const,
			habitId,
			icon: 'person-simple-run' as const,
			name: habitId,
			category: 'fitness' as const,
			isPrivate: false,
			...rule,
			target
		});
		const ids = ['h3', 'h1', 'h2', 'h4', 'h5', 'h6', 'h7', 'h8'];
		const layout = [...ids.slice(0, 4), null, ...ids.slice(4)];
		const card: Card = {
			id: 'card-1',
			month: '2026-10',
			size: 3,
			startDate: '2026-10-12',
			editableUntil: new Date('2026-10-14T00:00:00Z'),
			weekStartsOn: 'monday',
			rewards: { bingo: 'a', sixty: 'b', blackout: 'c' },
			squares: layout.map((id, i) =>
				id === null ? { id: 'center', position: i, isCenter: true as const } : square(i, id, i + 1)
			)
		};
		expect(draftFromCard(card)).toEqual({
			month: '2026-10',
			cardId: 'card-1',
			size: 3,
			habitIds: ids,
			targets: {},
			rewards: { bingo: 'a', sixty: 'b', blackout: 'c' },
			layout,
			copiedFrom: null,
			completed: []
		});

		const big: Card = {
			...card,
			size: 5,
			squares: Array.from({ length: 25 }, (_, i) =>
				i === 12 ? { id: 'center', position: 12, isCenter: true as const } : square(i, `h${i}`, 3)
			)
		};
		const bigDraft = draftFromCard(big);
		expect(bigDraft.layout).toHaveLength(25);
		expect(bigDraft.layout![12]).toBeNull();
		expect(bigDraft.habitIds).toHaveLength(24);
	});

	it('draftFromCard leaves the square of a deleted habit empty', () => {
		const squares = Array.from({ length: 9 }, (_, position) =>
			position === 4
				? { id: 'center', position, isCenter: true as const }
				: {
						id: `s${position}`,
						position,
						isCenter: false as const,
						habitId: position ? `h${position}` : null
					}
		);
		const card = {
			id: 'card-1',
			month: '2026-10',
			size: 3,
			rewards: { bingo: '', sixty: '', blackout: '' },
			squares
		};
		const draft = draftFromCard(card as unknown as Card);
		expect(draft.layout).toEqual([null, 'h1', 'h2', 'h3', null, 'h5', 'h6', 'h7', 'h8']);
	});

	describe('changeDraft', () => {
		const board = {
			...emptyDraft('2026-10'),
			size: 3 as const,
			habitIds: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'],
			layout: ['a', 'b', 'c', 'd', null, 'e', 'f', 'g', 'h']
		};

		it('keeps both of two changes made at once', async () => {
			await saveDraft(db, userId, board);
			await Promise.all([
				changeDraft(db, userId, '2026-10', (draft) => swapSquares(draft, 0, 1)),
				changeDraft(db, userId, '2026-10', (draft) => swapSquares(draft, 2, 3))
			]);
			const { layout } = await getDraft(db, userId, '2026-10');
			expect(layout).toEqual(['b', 'a', 'd', 'c', null, 'e', 'f', 'g', 'h']);
		});

		it('saves nothing when the change is refused, or there is no draft', async () => {
			await saveDraft(db, userId, board);
			expect(await changeDraft(db, userId, '2026-10', () => null)).toBeNull();
			expect(await getDraft(db, userId, '2026-10')).toEqual(board);
			expect(await changeDraft(db, userId, '2026-11', (draft) => draft)).toBeNull();
		});
	});
});
