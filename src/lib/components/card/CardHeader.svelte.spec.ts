import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { counts, type SquareState } from '#lib/game/square-state.ts';
import CardHeader from './CardHeader.svelte';

const rewards = { bingo: 'Ice cream', sixty: 'Movie night', blackout: 'A weekend away' };
const score = (overrides = {}) => ({
	counting: 4,
	percent: 44,
	lines: [] as number[][],
	tiers: [] as ('bingo' | 'sixtyPercent' | 'blackout')[],
	...overrides
});

const base = {
	monthName: 'October',
	daysLeft: 14,
	size: 3 as const,
	rewards,
	states: ['empty', 'empty', 'empty', 'empty', 'free', 'empty', 'empty', 'empty', 'empty'] as const
};
const props = (overrides: { states?: SquareState[] } & Record<string, unknown> = {}) => {
	const merged = {
		...base,
		states: [...base.states] as SquareState[],
		score: score(),
		...overrides
	};
	return { counting: merged.states.map(counts), ...merged };
};

describe('CardHeader', () => {
	it('shows the month, days left and percent complete, with no points', async () => {
		render(CardHeader, props());
		await expect
			.element(page.getByRole('heading', { level: 1, name: 'October Bingo' }))
			.toBeVisible();
		await expect.element(page.getByText('14 days left, 2 squares from a line')).toBeVisible();
		expect(page.getByText(/pts|points/).elements()).toHaveLength(0);
		await expect.element(page.getByText('44% complete')).toBeVisible();
	});

	it('uses the singular day', async () => {
		render(CardHeader, props({ daysLeft: 1 }));
		await expect.element(page.getByText(/^1 day left/)).toBeVisible();
	});

	it('celebrates a line, and says when none are left', async () => {
		const done = render(
			CardHeader,
			props({ states: ['complete', 'complete', 'complete', ...base.states.slice(3)] })
		);
		await expect.element(page.getByText(/Bingo!/)).toBeVisible();
		await done.unmount();
		render(CardHeader, props({ states: base.states.map((s) => (s === 'free' ? s : 'lost')) }));
		await expect.element(page.getByText(/no lines left this month/)).toBeVisible();
	});

	it('counts on-track squares toward a line, without calling it a bingo', async () => {
		// The middle row: two protected habits that count at month end, and the Free center.
		const states: SquareState[] = [...base.states];
		states[3] = 'held';
		states[5] = 'atRisk';
		const onTrack = render(
			CardHeader,
			props({ states, counting: states.map((s) => s === 'free') })
		);
		await expect.element(page.getByText(/on track for a bingo/)).toBeVisible();
		expect(page.getByText(/Bingo!/).elements()).toHaveLength(0);
		await onTrack.unmount();
		states[5] = 'empty';
		render(CardHeader, props({ states, counting: states.map((s) => s === 'free') }));
		await expect.element(page.getByText(/ 1 square from a line/)).toBeVisible();
	});

	it('uses a singular square', async () => {
		render(
			CardHeader,
			props({
				score: score({ tiers: ['bingo', 'sixtyPercent', 'blackout'] }),
				states: ['complete', 'complete', 'empty', ...base.states.slice(3)]
			})
		);
		await expect.element(page.getByText(/ 1 square from a line/)).toBeVisible();
	});

	const rows = () =>
		page
			.getByRole('list', { name: 'Rewards' })
			.getByRole('listitem')
			.elements()
			.map((li) => li.textContent?.replace(/\s+/g, ' ').trim());

	it('says how far away each reward is', () => {
		const states: SquareState[] = [...base.states];
		states[0] = 'lost';
		states[3] = 'complete';
		states[1] = 'held';
		render(CardHeader, props({ states }));
		expect(rows()).toEqual([
			'Ice cream Bingo 1 square away',
			'Movie night 5 squares 2 to go',
			'A weekend away Blackout Not this month'
		]);
	});

	it('says when a reward is on track or reached', () => {
		const states: SquareState[] = [...base.states];
		states[3] = 'held';
		states[5] = 'held';
		render(CardHeader, props({ states, counting: states.map((s) => s === 'free') }));
		expect(rows()[0]).toBe('Ice cream Bingo On track');
	});

	it('names the bigger middle tier on a 5×5 card and marks what is reached', () => {
		const states = Array.from({ length: 25 }, (_, i): SquareState => (i === 12 ? 'free' : 'empty'));
		render(CardHeader, props({ size: 5, states, score: score({ tiers: ['bingo'] }) }));
		expect(rows()).toEqual([
			'Ice cream Bingo Reached',
			'Movie night 12 squares 11 to go',
			'A weekend away Blackout 24 to go'
		]);
	});
});
