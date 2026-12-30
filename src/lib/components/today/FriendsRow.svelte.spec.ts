import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import FriendsRow from './FriendsRow.svelte';

const face = (name: string, logged = false) => ({
	userId: `id-${name}`,
	name,
	avatarIcon: 'star',
	photo: null,
	logged
});
const many = (n: number) => Array.from({ length: n }, (_, i) => face(`f${i}`));

describe('FriendsRow', () => {
	it('marks only friends who logged, and says nothing about the others', async () => {
		const { container } = render(FriendsRow, {
			friends: [face('ana', true), face('cleo')],
			onopen: vi.fn()
		});
		const ana = page.getByRole('link', { name: 'ana, logged today', exact: true });
		await expect.element(ana).toHaveAttribute('href', '/today/friends/id-ana');
		await expect.element(page.getByRole('link', { name: 'cleo', exact: true })).toBeVisible();
		expect(container.querySelectorAll('[data-logged]')).toHaveLength(1);
		expect(ana.element().querySelector('[data-logged]')).not.toBeNull();
	});

	it('shows ten friends without a button', async () => {
		render(FriendsRow, { friends: many(10), onopen: vi.fn() });
		await expect.element(page.getByRole('link', { name: 'f9' })).toBeVisible();
		await expect.element(page.getByText(/Show all/)).not.toBeInTheDocument();
	});

	it('folds the rest away past ten', async () => {
		render(FriendsRow, { friends: many(23), onopen: vi.fn() });
		expect(page.getByRole('link').elements()).toHaveLength(10);
		await page.getByText('Show all 23').click();
		expect(page.getByRole('link').elements()).toHaveLength(23);
	});

	it('is absent without friends', () => {
		const { container } = render(FriendsRow, { friends: [], onopen: vi.fn() });
		expect(container.querySelector('section')).toBeNull();
	});

	it('hands a tap to the page', async () => {
		const onopen = vi.fn((event: MouseEvent) => event.preventDefault());
		render(FriendsRow, { friends: [face('ana')], onopen });
		await page.getByRole('link', { name: 'ana' }).click();
		expect(onopen).toHaveBeenCalledWith(expect.any(MouseEvent), '/today/friends/id-ana');
	});
});
