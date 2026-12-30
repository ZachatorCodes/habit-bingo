import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import BuilderSteps from './BuilderSteps.svelte';

const steps = ['size', 'habits', 'board'] as const;

describe('BuilderSteps', () => {
	it('marks the current step and links completed ones', async () => {
		render(BuilderSteps, { steps: [...steps], current: 'habits', completed: ['size'] });
		const list = page.getByRole('list', { name: 'Card builder steps' });
		await expect.element(list).toBeInTheDocument();
		expect(page.getByRole('listitem').elements()).toHaveLength(3);
		await expect
			.element(page.getByRole('link', { name: /Size/ }))
			.toHaveAttribute('href', '/card/build/size');
		const current = page.getByText('Habits', { exact: true });
		await expect.element(current).toBeInTheDocument();
		expect(page.getByRole('link').elements()).toHaveLength(1);
		await expect.element(page.getByText('Step 2 of 3')).toBeInTheDocument();
		const marked = page
			.getByRole('listitem')
			.elements()
			.filter((li) => li.getAttribute('aria-current') === 'step');
		expect(marked).toHaveLength(1);
		expect(marked[0].textContent).toContain('Habits');
	});
});
