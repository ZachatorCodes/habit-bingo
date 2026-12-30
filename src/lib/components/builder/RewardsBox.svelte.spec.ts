import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import RewardsBox from './RewardsBox.svelte';

const action = '?/rewards';
const values = { bingo: 'Ice cream', sixty: 'Movie night', blackout: 'A weekend away' };

describe('RewardsBox', () => {
	it('lists the rewards, with the fields behind Edit rewards', async () => {
		render(RewardsBox, { values, middle: 5, action, missing: false });
		await expect.element(page.getByText('Ice cream')).toBeVisible();
		await expect.element(page.getByLabelText('First bingo')).not.toBeVisible();
		await page.getByText('Edit rewards').click();
		await expect.element(page.getByLabelText('5 squares')).toHaveValue('Movie night');
	});

	it('opens the fields when a reward is missing or refused', async () => {
		const { rerender } = render(RewardsBox, {
			values: { ...values, sixty: '' },
			middle: 5,
			action,
			missing: true
		});
		await expect.element(page.getByLabelText('5 squares')).toBeVisible();
		await rerender({ missing: false, errors: { bingo: 'Too long' } });
		await expect
			.element(page.getByLabelText('First bingo'))
			.toHaveAttribute('aria-invalid', 'true');
		await expect.element(page.getByLabelText('First bingo')).toBeVisible();
	});
});
