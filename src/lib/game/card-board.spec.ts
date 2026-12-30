import { describe, expect, it } from 'vitest';
import {
	copyCard,
	gaps,
	placeHabit,
	seatHabits,
	shuffleBoard,
	squareAt,
	startFresh,
	swapSquares,
	withoutMissing
} from './card-board.ts';
import { emptyDraft, squareRef, type CardDraft } from './card-draft.ts';

const LAYOUT = ['a', 'b', 'c', 'd', null, 'e', 'f', 'g', 'h'];
const IDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const rewards = { bingo: 'Ice cream', sixty: 'Movie night', blackout: 'A weekend away' };
const draft: CardDraft = {
	...emptyDraft('2026-11'),
	size: 3,
	habitIds: IDS,
	targets: { a: 3, c: 5 },
	rewards,
	layout: LAYOUT,
	copiedFrom: '2026-10'
};
const zero = () => 0;

describe('copyCard', () => {
	const card = {
		month: '2026-10',
		size: 3 as const,
		rewards,
		squares: LAYOUT.map((habitId) =>
			habitId === null ? { isCenter: true as const } : { isCenter: false as const, habitId }
		)
	};

	it('copies size, layout and rewards, without targets', () => {
		const copy = copyCard(card, '2026-11', new Set(IDS));
		expect(copy).toMatchObject({
			month: '2026-11',
			cardId: null,
			size: 3,
			habitIds: IDS,
			targets: {},
			rewards,
			layout: LAYOUT,
			copiedFrom: '2026-10'
		});
		expect(gaps(copy)).toEqual({ squares: [], rewards: [] });
	});

	it('leaves a square empty for a habit that is gone or archived', () => {
		const active = new Set(IDS.filter((id) => id !== 'c'));
		const deleted = {
			...card,
			squares: card.squares.map((s, i) =>
				i === 8 ? { isCenter: false as const, habitId: null } : s
			)
		};
		const copy = copyCard(deleted, '2026-11', active);
		expect(gaps(copy).squares).toEqual([2, 8]);
		expect(copy.habitIds).toEqual(['a', 'b', 'd', 'e', 'f', 'g']);
	});
});

describe('startFresh', () => {
	it('keeps only the month and the rewards', () => {
		expect(startFresh(draft)).toEqual({ ...emptyDraft('2026-11'), rewards });
	});
});

describe('placeHabit', () => {
	it('places a habit without moving the others, dropping the old target', () => {
		const next = placeHabit(draft, 2, 'x')!;
		expect(next.layout).toEqual(['a', 'b', 'x', 'd', null, 'e', 'f', 'g', 'h']);
		expect(next.habitIds).toEqual(['a', 'b', 'x', 'd', 'e', 'f', 'g', 'h']);
		expect(next.targets).toEqual({ a: 3 });
	});

	it('fills an empty square', () => {
		const empty = withoutMissing(draft, new Set(IDS.slice(1)));
		expect(gaps(empty).squares).toEqual([0]);
		expect(gaps(placeHabit(empty, 0, 'x')!).squares).toEqual([]);
	});

	it.each([[4], [-1], [9], [1.5], [NaN]])('refuses to place at %s', (position) => {
		expect(placeHabit(draft, position, 'x')).toBeNull();
	});

	it('refuses a habit already on the board, and a draft without a board', () => {
		expect(placeHabit(draft, 2, 'h')).toBeNull();
		expect(placeHabit({ ...draft, layout: null }, 2, 'x')).toBeNull();
	});
});

describe('swapSquares', () => {
	it('swaps two squares, also with an empty one', () => {
		expect(swapSquares(draft, 0, 8)!.layout).toEqual([
			'h',
			'b',
			'c',
			'd',
			null,
			'e',
			'f',
			'g',
			'a'
		]);
		const empty = withoutMissing(draft, new Set(IDS.slice(1)));
		const next = swapSquares(empty, 0, 8)!;
		expect(gaps(next).squares).toEqual([8]);
		expect(next.targets).toEqual({ c: 5 });
	});

	it.each([
		[4, 0],
		[0, 4],
		[3, 3],
		[0, 9]
	])('refuses to swap %i and %i', (a, b) => {
		expect(swapSquares(draft, a, b)).toBeNull();
	});
});

describe('squareAt', () => {
	it('finds a square only while it still holds what the page showed', () => {
		expect(squareAt(draft, squareRef(5, 'e'))).toBe(5);
		expect(squareAt(draft, squareRef(5, 'f'))).toBeNull();
		expect(squareAt(draft, squareRef(5, null))).toBeNull();
		const empty = withoutMissing(draft, new Set(IDS.slice(1)));
		expect(squareAt(empty, squareRef(0, null))).toBe(0);
	});

	it.each(['', 'x', '4:', '9:', ':a', '0'])('refuses "%s"', (ref) => {
		expect(squareAt(draft, ref)).toBeNull();
		expect(squareAt({ ...draft, layout: null }, ref)).toBeNull();
	});
});

describe('shuffleBoard', () => {
	it('shuffles empty squares along and keeps the center', () => {
		const empty = withoutMissing(draft, new Set(IDS.slice(1)));
		const next = shuffleBoard(empty, zero);
		expect(next.layout![4]).toBeNull();
		expect(gaps(next).squares).toHaveLength(1);
		expect(next.layout).not.toEqual(empty.layout);
		expect(next.habitIds.toSorted()).toEqual(IDS.slice(1));
	});
});

describe('seatHabits', () => {
	it('seats changed picks in the freed squares', () => {
		const next = seatHabits(draft, ['x', 'a', 'c', 'd', 'e', 'f', 'h', 'y'], zero);
		expect(next.layout).toEqual(['a', 'x', 'c', 'd', null, 'e', 'f', 'y', 'h']);
		expect(next.targets).toEqual({ a: 3, c: 5 });
	});

	it('leaves a freed square empty when nothing takes it', () => {
		expect(gaps(seatHabits(draft, IDS.slice(1), zero)).squares).toEqual([0]);
	});

	it('shuffles when there is no layout yet, or it is for another size', () => {
		for (const layout of [null, ['a', null, 'b']]) {
			const next = seatHabits({ ...draft, layout }, IDS, zero);
			expect(next.layout).toHaveLength(9);
			expect(next.layout![4]).toBeNull();
			expect(next.habitIds.toSorted()).toEqual(IDS);
		}
	});
});

describe('withoutMissing', () => {
	it('returns the same draft when nothing is missing', () => {
		expect(withoutMissing(draft, new Set(IDS))).toBe(draft);
	});

	it('seats a draft that has fewer picks than squares, or more', () => {
		expect(gaps(seatHabits({ ...draft, layout: null }, ['a', 'b'], zero)).squares).toHaveLength(6);
		const many = seatHabits({ ...draft, layout: null }, [...IDS, 'x'], zero);
		expect(many.habitIds.toSorted()).toEqual(IDS);
	});

	it('drops picks before there is a board', () => {
		const next = withoutMissing({ ...draft, layout: null }, new Set(['a', 'b']));
		expect(next).toMatchObject({ habitIds: ['a', 'b'], targets: { a: 3 }, layout: null });
	});
});

describe('gaps', () => {
	it('names missing rewards', () => {
		const some = { ...draft, rewards: { bingo: 'Ice cream', sixty: ' ', blackout: '' } };
		expect(gaps(some)).toEqual({ squares: [], rewards: ['sixty', 'blackout'] });
	});

	it('has no empty squares before there is a board', () => {
		expect(gaps({ ...draft, layout: null }).squares).toEqual([]);
	});
});
