import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import TeamGoal from './TeamGoal.svelte';

const base = { month: '2026-12', goal: 240, total: 168, yours: 31, daysLeft: 9, reached: false };
const props = (over = {}) => ({ goal: { ...base, ...over } });
const text = (el: Element) => el.textContent?.replace(/\s+/g, ' ').trim();

describe('TeamGoal', () => {
	it('shows how far the group is, in words as well as a bar', async () => {
		const { container } = render(TeamGoal, props());
		const panel = page.getByRole('region', { name: 'December together' });
		await expect.element(panel).toBeVisible();
		expect(text(panel.element())).toBe(
			'December together 9 days left 168 of 240 check-ins You added 31'
		);
		const fill = container.querySelector<HTMLElement>('[data-bar] [data-fill]')!;
		expect(fill.style.width).toBe('70%');
		expect(container.querySelector('[data-bar]')).not.toBeNull();
		expect(fill.closest('[aria-hidden="true"]')).not.toBeNull();
	});

	it('names the last day', async () => {
		render(TeamGoal, props({ daysLeft: 1, total: 0 }));
		await expect.element(page.getByText('Last day')).toBeVisible();
		await expect.element(page.getByText('0 of 240 check-ins')).toBeVisible();
	});

	it('celebrates a goal the group reached', async () => {
		const { container } = render(TeamGoal, props({ reached: true, total: 251, yours: 44 }));
		const panel = page.getByRole('region', { name: 'You did it together' });
		await expect.element(panel).toBeVisible();
		expect(text(panel.element())).toBe(
			'You did it together 251 check-ins, goal 240 You added 44. Every check-in still counts until December 31.'
		);
		expect(container.querySelector('[data-bar]')).toBeNull();
	});

	it('stays honest when an undo takes a reached goal back under', async () => {
		render(TeamGoal, props({ reached: true, total: 238 }));
		await expect.element(page.getByText('238 check-ins, goal 240')).toBeVisible();
	});
});
