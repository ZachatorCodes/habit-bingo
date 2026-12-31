import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import FriendDay from './FriendDay.svelte';

const item = {
	id: 'e1',
	type: 'checkIn' as const,
	payload: { name: 'Go biking', icon: 'bicycle', date: '2026-10-23', count: 1 },
	category: 'fitness' as const,
	createdAt: new Date('2026-10-23T11:55:00Z'),
	author: { userId: 'u1', displayUsername: 'ana', avatarIcon: 'star', photo: null },
	group: null,
	reactions: { heart: 0, fire: 0, 'hands-clapping': 0, trophy: 0, star: 0, smiley: 0 },
	mine: null
};
const props = (items: (typeof item)[], over = {}) => ({
	day: { userId: 'u1', name: 'ana', groupId: 'g1', items, now: new Date('2026-10-23T12:00:00Z') },
	onrefresh: async () => true,
	...over
});

describe('FriendDay', () => {
	it("lists today's posts, reacting on the friend's own page", async () => {
		const { container } = render(FriendDay, props([item]));
		await expect.element(page.getByRole('listitem')).toHaveTextContent('Go biking');
		for (const form of container.querySelectorAll('form'))
			expect(form.getAttribute('action')).toBe('/today/friends/u1?/react');
		await expect
			.element(page.getByRole('link', { name: 'See their card' }))
			.toHaveAttribute('href', '/groups/g1/members/u1');
	});

	it('says so when there is nothing, without calling anyone late', async () => {
		const { container } = render(FriendDay, props([]));
		await expect.element(page.getByText('Nothing to show today.')).toBeVisible();
		await expect.element(page.getByRole('link', { name: 'See their card' })).toBeVisible();
		expect(container.querySelector('li')).toBeNull();
	});

	it('shows the name as a heading only on its own page', async () => {
		render(FriendDay, props([], { titled: true, message: 'That post is no longer there.' }));
		await expect.element(page.getByRole('heading', { level: 1 })).toHaveTextContent('ana');
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('That post is no longer there.');
	});
});
