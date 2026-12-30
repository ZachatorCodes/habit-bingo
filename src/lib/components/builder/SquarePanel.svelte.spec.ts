import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import SquarePanel from './SquarePanel.svelte';

const rule = { direction: 'atLeast', period: 'month', countMode: 'times' } as const;
const bike = {
	id: 'bike',
	icon: 'bicycle',
	name: 'Go biking',
	category: 'fitness',
	...rule,
	target: 3
} as const;
const read = {
	id: 'read',
	icon: 'book-open',
	name: 'Read',
	category: 'learning',
	...rule,
	target: 2
} as const;
const values = {
	icon: '',
	name: '',
	category: 'other',
	direction: 'atLeast',
	period: 'week',
	countMode: 'days',
	target: 3,
	isPrivate: false
};
const square = {
	position: 0,
	ref: '0:bike',
	habit: bike,
	target: 1,
	starting: 1,
	normal: 3,
	range: { min: 1, max: 60 }
};
const props = {
	square,
	choices: [read],
	surprise: 'library' as const,
	logged: 0,
	values,
	keep: '',
	save: () => () => {}
};

describe('SquarePanel', () => {
	it('shows the normal target when it was shortened', async () => {
		render(SquarePanel, props);
		await page.getByText('Adjust target').click();
		await expect.element(page.getByText('Normally 3')).toBeInTheDocument();
		await expect.element(page.getByRole('spinbutton', { name: 'Target' })).toHaveValue(1);
	});

	it('steps the target within its range', async () => {
		render(SquarePanel, props);
		await page.getByText('Adjust target').click();
		await page.getByRole('button', { name: 'One less' }).click();
		await expect.element(page.getByRole('spinbutton')).toHaveValue(1);
		await page.getByRole('button', { name: 'One more' }).click();
		await expect.element(page.getByRole('spinbutton')).toHaveValue(2);
	});

	it('lists Surprise me, then habits, then New habit', async () => {
		render(SquarePanel, props);
		await page.getByText('Change habit').click();
		await expect.element(page.getByRole('button', { name: 'Surprise me' })).toBeVisible();
		await expect.element(page.getByRole('button', { name: /Read/ })).toBeVisible();
		await expect.element(page.getByText('New habit')).toBeVisible();
	});

	it('says when Surprise me adds a Quick start habit, or can not help', async () => {
		const { rerender } = render(SquarePanel, { ...props, choices: [], surprise: 'starter' });
		await page.getByText('Change habit').click();
		await expect
			.element(page.getByRole('button', { name: 'Surprise me (adds a Quick start habit)' }))
			.toBeVisible();
		await rerender({ surprise: null });
		expect(page.getByRole('button', { name: /Surprise me/ }).elements()).toHaveLength(0);
	});

	it('warns that changing a logged habit deletes its check-ins', async () => {
		const { rerender } = render(SquarePanel, { ...props, logged: 2 });
		await page.getByText('Change habit').click();
		await expect
			.element(page.getByText('2 check-ins will be deleted when you save.'))
			.toBeVisible();
		await rerender({ logged: 1 });
		await expect.element(page.getByText('1 check-in will be deleted when you save.')).toBeVisible();
	});

	it('opens the list for an empty square', async () => {
		render(SquarePanel, { ...props, square: { position: 0, ref: '0:', habit: null } });
		await expect.element(page.getByRole('heading', { name: 'Pick a habit' })).toBeVisible();
		await expect.element(page.getByRole('button', { name: /Read/ })).toBeVisible();
		expect(page.getByText('Adjust target').elements()).toHaveLength(0);
	});
});
