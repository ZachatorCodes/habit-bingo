import { describe, expect, it } from 'vitest';
import {
	STEPS,
	type Step,
	boardSquares,
	canOpen,
	complete,
	emptyDraft,
	firstOpenStep,
	keptSquares,
	parseDraft,
	readTarget,
	startDateOf,
	startingTarget,
	stepsFor,
	type PickedHabit
} from './card-draft.ts';

describe('card draft rules', () => {
	it('orders steps and finds the first open one', () => {
		expect(STEPS).toEqual(['size', 'habits', 'board']);
		const draft = emptyDraft('2026-10');
		expect(stepsFor(draft)).toEqual([...STEPS]);
		expect(firstOpenStep(draft)).toBe('size');
		expect(canOpen(draft, 'size')).toBe(true);
		expect(canOpen(draft, 'habits')).toBe(false);

		const done = { ...draft, completed: ['size', 'habits'] as Step[] };
		expect(firstOpenStep(done)).toBe('board');
		expect(canOpen(done, 'board')).toBe(true);
		expect(firstOpenStep({ ...done, completed: [...STEPS] })).toBe('board');
	});

	it.each([{ cardId: 'card-1' }, { copiedFrom: '2026-09' }])(
		'has only the board for %o',
		(part) => {
			const draft = { ...emptyDraft('2026-10'), ...part };
			expect(stepsFor(draft)).toEqual(['board']);
			expect(canOpen(draft, 'board')).toBe(true);
			expect(canOpen(draft, 'habits')).toBe(false);
		}
	);
});

const read: PickedHabit = {
	id: 'read',
	icon: 'book-open',
	name: 'Read',
	category: 'learning',
	direction: 'atLeast',
	period: 'month',
	countMode: 'days',
	target: 10
};
const walk: PickedHabit = {
	id: 'walk',
	icon: 'person-simple-walk',
	name: 'Walk',
	category: 'fitness',
	direction: 'atLeast',
	period: 'week',
	countMode: 'days',
	target: 3
};

describe('step progress', () => {
	const draft = { ...emptyDraft('2026-10'), completed: ['size', 'habits', 'targets'] as Step[] };

	it('complete marks a step done, keeping step order', () => {
		expect(complete(emptyDraft('2026-10'), 'habits').completed).toEqual(['habits']);
		expect(complete({ ...draft, completed: ['habits'] }, 'size').completed).toEqual([
			'size',
			'habits'
		]);
	});
});

describe('picked habits', () => {
	const card = {
		id: 'card-1',
		startDate: '2026-10-05',
		squares: [
			{ isCenter: true as const },
			{ isCenter: false as const, habitId: null, ...walk },
			{ isCenter: false as const, habitId: 'read', ...read, id: 'square-1', target: 7 }
		]
	};

	it('keptSquares maps the edited card squares by habit id, skipping the center and gaps', () => {
		const kept = keptSquares(card);
		expect([...kept.keys()]).toEqual(['read']);
		expect(kept.get('read')).toMatchObject({ id: 'read', target: 7 });
		expect(keptSquares(null).size).toBe(0);
	});

	it('startDateOf: the edited card start, today this month, or the 1st of next month', () => {
		const editing = { ...emptyDraft('2026-10'), cardId: 'card-1' };
		expect(startDateOf('2026-10-20', card, editing)).toBe('2026-10-05');
		expect(startDateOf('2026-10-20', null, emptyDraft('2026-10'))).toBe('2026-10-20');
		expect(startDateOf('2026-10-27', null, emptyDraft('2026-11'))).toBe('2026-11-01');
		expect(startDateOf('2026-10-20', card, emptyDraft('2026-10'))).toBe('2026-10-20');
	});

	it('startingTarget keeps a kept habit target and prorates a new one', () => {
		const kept = keptSquares(card);
		expect(startingTarget(kept.get('read')!, kept, '2026-10-19')).toBe(7);
		expect(startingTarget(read, new Map(), '2026-10-19')).toBe(4);
	});

	describe('boardSquares', () => {
		const habits = new Map([read, walk].map((h) => [h.id, h]));
		const layout = ['read', null, null, null, null, null, null, null, 'walk'];

		it('gives each square its habit and target, and says when it was shortened', () => {
			const draft = { ...emptyDraft('2026-10'), layout, targets: { walk: 5 } };
			const squares = boardSquares(draft, habits, new Map(), '2026-10-19');
			expect(squares).toHaveLength(9);
			expect(squares[0]).toEqual({
				position: 0,
				ref: '0:read',
				habit: read,
				target: 4,
				starting: 4,
				normal: 10,
				range: { min: 1, max: 31 }
			});
			expect(squares[8]).toMatchObject({ habit: walk, target: 5, starting: 3, normal: null });
			expect(squares[1]).toEqual({ position: 1, ref: '1:', habit: null });
			expect(squares[4]).toBeNull();
		});

		it("keeps the card's own target for a habit already on it", () => {
			const draft = { ...emptyDraft('2026-10'), layout };
			const kept = keptSquares(card);
			const [first] = boardSquares(draft, new Map([...habits, ...kept]), kept, '2026-10-19');
			expect(first).toMatchObject({ target: 7, starting: 7, normal: null });
		});
	});
});

describe('readTarget', () => {
	it.each([
		['5', { ok: true, target: 5 }],
		[' 3 ', { ok: true, target: null }],
		['', { ok: true, target: null }],
		['0', { ok: false, message: 'Pick a number from 1 to 7.' }],
		['8', { ok: false, message: 'Pick a number from 1 to 7.' }],
		['1.5', { ok: false, message: 'Pick a number from 1 to 7.' }]
	])('reads "%s"', (typed, expected) => {
		expect(readTarget(typed, walk, 3)).toEqual(expected);
	});
});

describe('parseDraft', () => {
	const stored = {
		month: '2026-10',
		cardId: null,
		size: 3,
		habitIds: ['a', 'b'],
		targets: { a: 2 },
		rewards: { bingo: 'Pizza', sixty: '', blackout: '' },
		layout: ['a', null, 'b'],
		copiedFrom: '2026-09',
		completed: ['size', 'habits']
	};

	it('reads a draft saved without copiedFrom', () => {
		expect(parseDraft({ ...stored, copiedFrom: undefined })).toEqual({
			...stored,
			copiedFrom: null
		});
	});

	it('opens a draft saved on the old Targets step', () => {
		const old = { ...stored, copiedFrom: undefined, completed: ['size', 'habits', 'targets'] };
		const draft = parseDraft(old)!;
		expect(draft).toEqual({ ...stored, copiedFrom: null, completed: ['size', 'habits'] });
		expect(firstOpenStep(draft)).toBe('board');
	});

	it('reads a stored draft, dropping unknown keys', () => {
		expect(parseDraft(stored)).toEqual(stored);
		expect(parseDraft({ ...stored, extra: 1, rewards: { ...stored.rewards, extra: 2 } })).toEqual(
			stored
		);
		expect(parseDraft({ ...stored, cardId: 'c', size: null, layout: null })).toEqual({
			...stored,
			cardId: 'c',
			size: null,
			layout: null
		});
		expect(parseDraft({ ...stored, size: 5 })?.size).toBe(5);
	});

	it.each([
		['not an object', 'draft'],
		['null', null],
		['an array', []],
		['a bad month', { ...stored, month: 7 }],
		['a bad card id', { ...stored, cardId: 1 }],
		['a bad size', { ...stored, size: 4 }],
		['bad habit ids', { ...stored, habitIds: [1] }],
		['habit ids not a list', { ...stored, habitIds: 'a' }],
		['bad targets', { ...stored, targets: { a: '2' } }],
		['targets not an object', { ...stored, targets: null }],
		['targets as a list', { ...stored, targets: [1] }],
		['bad rewards', { ...stored, rewards: { bingo: 'x', sixty: '' } }],
		['rewards missing', { ...stored, rewards: undefined }],
		['a bad layout', { ...stored, layout: [1] }],
		['a layout not a list', { ...stored, layout: 'a' }],
		['a bad step', { ...stored, completed: ['dance'] }],
		['steps not a list', { ...stored, completed: 'size' }]
	])('rejects %s', (_, data) => {
		expect(parseDraft(data)).toBeNull();
	});
});
