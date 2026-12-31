import { describe, expect, it } from 'vitest';
import { countsFrom, goalFrom, starterShare } from './team-goal.ts';

describe('goalFrom', () => {
	it.each([
		[215, 5, 240], // 236.5 rounds up
		[100, 2, 110], // exactly 10% more
		[0, 3, 30], // floor: 10 each
		[20, 5, 50], // the floor beats 22
		[1, 0, 10]
	])('last month %i with %i members gives %i', (last, members, goal) =>
		expect(goalFrom(last, members)).toBe(goal)
	);
});

describe('starterShare', () => {
	it.each([
		['2026-12', '2026-12-01', 10],
		['2026-12', '2026-12-23', 3], // 9 of 31 days: 2.9
		['2026-12', '2026-12-31', 1],
		['2026-12', '2026-11-30', 10], // joined before the month, by their own clock
		['2026-12', '2027-01-01', 1], // already past it, by their own clock
		['2028-02', '2028-02-15', 6] // 15 of 29 days: 5.2
	])('in %s, joining %s brings %i', (month, joined, share) =>
		expect(starterShare(month, joined)).toBe(share)
	);
});

describe('countsFrom', () => {
	it('is the join day, or the day after they left if that is later', () => {
		expect(countsFrom('2026-12-10', null)).toBe('2026-12-10');
		expect(countsFrom('2026-12-10', '2026-12-10')).toBe('2026-12-11');
		expect(countsFrom('2026-12-20', '2026-12-10')).toBe('2026-12-20');
	});
});
