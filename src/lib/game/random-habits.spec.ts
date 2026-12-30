import { describe, expect, it } from 'vitest';
import type { CategoryId } from './categories.ts';
import { fillRest, surpriseHabit } from './random-habits.ts';

const choice = (id: string, category: CategoryId) => ({ id, category });

describe('surpriseHabit', () => {
	const board: CategoryId[] = ['mind', 'mind', 'home'];

	it.each([0, 0.5, 0.999])('prefers the category with the fewest squares (random %f)', (n) => {
		const choices = [choice('yoga', 'mind'), choice('dust', 'home'), choice('run', 'fitness')];
		expect(surpriseHabit(choices, board, () => n)).toBe('run');
	});

	it('picks at random between equals', () => {
		const choices = [choice('run', 'fitness'), choice('call', 'social')];
		expect(surpriseHabit(choices, board, () => 0)).toBe('run');
		expect(surpriseHabit(choices, board, () => 0.999)).toBe('call');
	});

	it('returns null with nothing to pick', () => {
		expect(surpriseHabit([], board, () => 0)).toBeNull();
	});
});

describe('fillRest', () => {
	const library = (count: number) =>
		Array.from({ length: count }, (_, i) => choice(`l${i}`, i % 2 ? 'home' : 'health'));
	const picked = [choice('must', 'mind'), choice('have', 'mind')];
	const starters = [choice('s0', 'fitness'), choice('s1', 'social')];
	const fill = (books: number, need = 8) =>
		fillRest({
			need,
			picked,
			library: [...picked, ...library(books)],
			starters,
			random: () => 0.4
		});

	it('fills to the need, keeping every must-have first', () => {
		const { habitIds, starterIds, short } = fill(10);
		expect(habitIds.slice(0, 2)).toEqual(['must', 'have']);
		expect(new Set(habitIds).size).toBe(8);
		expect({ starterIds, short }).toEqual({ starterIds: [], short: 0 });
	});

	it('spreads the picks across categories', () => {
		const { habitIds } = fill(10);
		const homes = habitIds.filter((id) => id.startsWith('l') && Number(id.slice(1)) % 2);
		expect(homes).toHaveLength(3);
	});

	it('uses starters only when the library runs out', () => {
		const { habitIds, starterIds, short } = fill(4);
		expect(habitIds).toHaveLength(6);
		expect(starterIds.toSorted()).toEqual(['s0', 's1']);
		expect(short).toBe(0);
	});

	it('says how many are still missing', () => {
		expect(fill(1)).toMatchObject({ short: 3 });
	});

	it('leaves too many picks alone', () => {
		expect(fill(3, 1)).toEqual({ habitIds: ['must', 'have'], starterIds: [], short: 0 });
	});
});
