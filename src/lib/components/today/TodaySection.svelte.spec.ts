import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import TodaySection from './TodaySection.svelte';

const view = { state: 'held' as const, progress: 0, text: '0/1 today', count: 0 };
const row = (name: string) => ({
	squareId: name,
	icon: 'drop',
	name,
	category: 'health' as const,
	bingo: false,
	...view,
	ifLogged: view,
	ifUndone: null
});
const props = { id: 'done', heading: 'Done', day: '2026-10-20', keep: '' };

describe('TodaySection', () => {
	it('shows nothing without rows', () => {
		const { container } = render(TodaySection, { ...props, rows: [] });
		expect(container.querySelector('section')).toBeNull();
	});

	it('names an open section by its heading', async () => {
		render(TodaySection, { ...props, heading: 'Due soon', rows: [row('Walk')] });
		await expect.element(page.getByRole('heading', { level: 2, name: 'Due soon' })).toBeVisible();
		await expect.element(page.getByRole('region', { name: 'Due soon' })).toBeVisible();
		await expect.element(page.getByText('Walk')).toBeVisible();
	});

	it('folds with a count until it is tapped', async () => {
		render(TodaySection, { ...props, rows: [row('Walk'), row('Read')], folded: true });
		await expect.element(page.getByText('Walk')).not.toBeVisible();
		await page.getByText('Done (2)').click();
		await expect.element(page.getByText('Walk')).toBeVisible();
	});

	it('can start open', async () => {
		render(TodaySection, { ...props, rows: [row('Walk')], folded: true, open: true });
		await expect.element(page.getByText('Walk')).toBeVisible();
	});
});
