import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import FeedItem from './FeedItem.svelte';

const now = new Date('2026-10-23T12:00:00Z');
const base = {
	id: 'e1',
	type: 'squareComplete' as const,
	payload: { name: 'Go biking', icon: 'bicycle' } as Record<string, unknown>,
	category: 'fitness' as const,
	createdAt: new Date('2026-10-23T11:55:00Z'),
	author: { userId: 'u1', displayUsername: 'ana', avatarIcon: 'star', photo: null },
	group: null,
	reactions: { heart: 2, fire: 0, 'hands-clapping': 0, trophy: 0, star: 0, smiley: 0 },
	mine: 'heart' as const
};
const props = (over: Record<string, unknown> = {}) => ({
	item: { ...base, ...over },
	groupId: 'g1',
	now
});

describe('FeedItem', () => {
	const post = () => page.getByRole('link').element();
	const read = (el: Element) => el.textContent?.replace(/\s+/g, ' ').trim();

	it("shows a group's own post without a person or a link", async () => {
		render(
			FeedItem,
			props({
				type: 'teamGoal',
				payload: { month: '2026-12' },
				category: null,
				author: null,
				group: { name: 'Climbers', icon: 'mountains' },
				mine: null
			})
		);
		await expect.element(page.getByText("Reached December's goal together")).toBeVisible();
		await expect.element(page.getByText('Climbers · 5m')).toBeVisible();
		expect(page.getByRole('link').elements()).toHaveLength(0);
		await expect.element(page.getByLabelText('2 reactions, add yours')).toBeVisible();
	});

	it.each([
		['squareComplete', { name: 'Go biking' }, 'Go biking @ana completed · 5m'],
		['squareComplete', { private: true }, 'Private habit @ana completed · 5m'],
		['bingo', {}, 'Bingo! @ana · 5m'],
		['sixtyPercent', { squares: 12 }, '12 squares @ana · 5m'],
		['sixtyPercent', {}, 'Middle reward @ana · 5m'],
		['blackout', {}, 'Blackout! @ana · 5m'],
		['cardStarted', { month: '2026-10' }, 'Started their October card @ana · 5m'],
		[
			'checkIn',
			{ name: 'Drink water', date: '2026-10-22', count: 1 },
			'Drink water @ana logged · 5m'
		],
		[
			'checkIn',
			{ name: 'Drink water', date: '2026-10-22', count: 8 },
			'Drink water @ana logged ×8 · 5m'
		],
		['checkIn', { private: true, date: '2026-10-22', count: 1 }, 'Private habit @ana logged · 5m'],
		[
			'checkIn',
			{ name: 'Drink water', date: '2026-10-22', count: 2, backfilled: true },
			'Drink water @ana logged ×2 for Thu, Oct 22 · 5m'
		]
	])('reads %s %o', (type, payload, text) => {
		render(FeedItem, props({ type, payload }));
		expect(read(post())).toBe(text);
	});

	it("colors a habit's tile by its type, card news yellow and a private habit gray", () => {
		const tile = (over: Record<string, unknown>) => {
			const { container, unmount } = render(FeedItem, props(over));
			const type = container
				.querySelector('[data-fill]')!
				.parentElement!.className.match(/type-\w+/)![0];
			unmount();
			return type;
		};
		expect(tile({})).toBe('type-fitness');
		expect(tile({ type: 'bingo', payload: {}, category: null })).toBe('type-learning');
		expect(tile({ payload: { private: true }, category: null })).toBe('type-other');
	});

	it('shows relative time', async () => {
		render(FeedItem, props());
		await expect.element(page.getByText('5m', { exact: true })).toBeVisible();
	});

	it('shows the two most used reactions and the total on one button', async () => {
		const { container } = render(
			FeedItem,
			props({
				reactions: { heart: 1, fire: 3, 'hands-clapping': 0, trophy: 1, star: 0, smiley: 1 },
				mine: null
			})
		);
		const summary = container.querySelector('summary')!;
		expect(summary.getAttribute('aria-label')).toBe('6 reactions, add yours');
		expect(
			[...summary.querySelectorAll('[data-reaction]')].map((el) => el.getAttribute('data-reaction'))
		).toEqual(['fire', 'heart']);
		expect(read(summary)).toBe('6');
	});

	it.each([
		[{ heart: 0 }, null, 'Add a reaction'],
		[{ heart: 1 }, null, '1 reaction, add yours'],
		[{ heart: 2 }, 'heart', '2 reactions, you reacted']
	])('names the reaction button %o', (some, mine, name) => {
		const { container } = render(
			FeedItem,
			props({ reactions: { ...base.reactions, ...some }, mine })
		);
		expect(container.querySelector('summary')!.getAttribute('aria-label')).toBe(name);
	});

	it('holds all six reactions with their counts', () => {
		const { container } = render(FeedItem, props());
		const names = [...container.querySelectorAll('form button')].map((b) =>
			b.getAttribute('aria-label')
		);
		expect(names).toHaveLength(6);
		expect(names[0]).toBe('React with heart, 2, you reacted');
		expect(names[1]).toBe('React with fire, 0');
	});

	it('closes and hands focus back after reacting', async () => {
		vi.spyOn(window, 'fetch').mockReturnValue(new Promise(() => {}));
		const { container } = render(FeedItem, props());
		const details = container.querySelector('details')!;
		details.open = true;
		container.querySelectorAll<HTMLButtonElement>('form button')[1].click();
		await expect.poll(() => details.open).toBe(false);
		const summary = container.querySelector('summary')!;
		expect(document.activeElement).toBe(summary);
		expect(summary.getAttribute('aria-label')).toBe('2 reactions, you reacted');
	});
});
