import { describe, expect, it } from 'vitest';
import { orderFriends } from './friends.ts';

const friend = (name: string, loggedAt: string | null, userId = name) => ({
	userId,
	name,
	loggedAt: loggedAt ? new Date(loggedAt) : null
});

describe('orderFriends', () => {
	it('puts friends who logged first, newest first, then the rest by name', () => {
		const friends = [
			friend('dev', null),
			friend('Cleo', null),
			friend('ana', '2026-10-20T08:00:00Z'),
			friend('ben', '2026-10-20T09:00:00Z')
		];
		expect(orderFriends(friends).map((f) => f.name)).toEqual(['ben', 'ana', 'Cleo', 'dev']);
		expect(friends[0].name).toBe('dev');
	});

	it('keeps a steady order for equal names and times', () => {
		const at = '2026-10-20T08:00:00Z';
		const friends = [
			friend('Someone', null, 'd'),
			friend('Someone', null, 'c'),
			friend('Someone', at, 'b'),
			friend('Someone', at, 'a')
		];
		expect(orderFriends(friends).map((f) => f.userId)).toEqual(['a', 'b', 'c', 'd']);
	});
});
