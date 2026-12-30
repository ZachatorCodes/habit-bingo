import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import BingoSquare from './BingoSquare.svelte';

type Props = Parameters<typeof render<typeof BingoSquare>>[1];
const water = { icon: 'drop', label: 'Water', category: 'health' as const };
const draw = (props: Props) => {
	const { container } = render(BingoSquare, props);
	return {
		square: container.querySelector<HTMLElement>('[role="img"]')!,
		fill: container.querySelector<HTMLElement>('[data-fill]'),
		badge: container.querySelector('[data-badge]')?.getAttribute('data-badge') ?? null,
		marks: container.querySelectorAll('[data-mark]').length,
		container
	};
};

describe('BingoSquare', () => {
	it('names the habit and state for screen readers', async () => {
		render(BingoSquare, { ...water, state: 'held', progress: 0.5 });
		await expect.element(page.getByRole('img', { name: 'Water: protected' })).toBeInTheDocument();
	});

	it('draws the icon as an svg, falling back for unknown names', () => {
		expect(draw({ ...water, state: 'empty' }).container.querySelector('svg')).not.toBeNull();
		expect(
			draw({ ...water, icon: 'nope', state: 'empty' }).container.querySelector('svg')
		).not.toBeNull();
	});

	it.each([
		['empty', 0, '0', null, 0],
		['inProgress', 0.62, '62', null, 2],
		['held', 0.5, '50', 'held', 2],
		['held', 0, '0', 'held', 0],
		['atRisk', 0.25, '25', 'atRisk', 2],
		['lost', 0, '0', 'lost', 0],
		// Full: a finished goal, and a kept-up habit once the month is over.
		['complete', 1, '100', 'complete', 0],
		['held', 1, '100', 'held', 0]
	] as const)('%s at %s has its fill, badge and edge marks', (state, progress, ...expected) => {
		const { fill, badge, marks } = draw({ ...water, state, progress });
		expect([fill!.dataset.fill, badge, marks]).toEqual(expected);
		expect(fill!.style.height).toBe(`${expected[0]}%`);
	});

	it('protected has a solid outline and at risk a dashed one', () => {
		const classes = (state: 'held' | 'atRisk') => draw({ ...water, state }).square.classList;
		expect(classes('held')).toContain('border-edge');
		expect(classes('held')).not.toContain('border-dashed');
		expect(classes('atRisk')).toContain('border-dashed');
	});

	it("takes its habit type's color, and gray without one", () => {
		expect(draw({ ...water, state: 'empty' }).square.className).toContain('type-health');
		const hidden = draw({ icon: 'lock', label: 'Private', state: 'inProgress', progress: 0.5 });
		expect(hidden.square.className).toContain('type-other');
		expect(hidden.container.textContent).toContain('Private');
	});

	it('free is ink and says "Free", with no fill or badge', () => {
		const { square, fill, badge } = draw({ icon: 'star', label: 'Free', state: 'free' });
		expect(square.textContent).toContain('Free');
		expect(square.getAttribute('aria-label')).toBe('Free');
		expect(square.classList).toContain('bg-ink');
		expect([fill, badge]).toEqual([null, null]);
	});

	it('buildNext shows the rocket and "Next month" in a dashed outline', () => {
		const { square } = draw({ icon: 'rocket', label: 'Build', state: 'buildNext' });
		expect(square.textContent).toContain('Next month');
		expect(square.querySelector('svg')).not.toBeNull();
		expect(square.classList).toContain('border-dashed');
	});

	it('the center is ink with a check once next month is ready', () => {
		const { square, badge } = draw({ icon: 'rocket', label: 'November ready', state: 'complete' });
		expect(square.classList).toContain('bg-ink');
		expect(badge).toBe('complete');
		// A habit with the rocket icon keeps its own color.
		const habit = draw({ ...water, icon: 'rocket', state: 'complete', progress: 1 });
		expect(habit.fill!.dataset.fill).toBe('100');
	});

	it('always shows the name on up to two lines, struck through when lost', () => {
		const { square } = draw({ ...water, state: 'lost' });
		const name = square.querySelector('[data-label]')!;
		expect(name.textContent).toContain('Water');
		expect(name.className).toContain('line-through');
		expect(name.className).toContain('line-clamp-2');
	});

	it('pops only on a real change to complete, not on first render', async () => {
		const first = render(BingoSquare, { ...water, state: 'complete' });
		await new Promise((r) => setTimeout(r, 20));
		expect(first.container.querySelector('[data-state]')!.classList.contains('pop')).toBe(false);
		const c = render(BingoSquare, { ...water, label: 'Tea', state: 'inProgress' });
		await c.rerender({ state: 'complete' });
		await expect.poll(() => c.container.querySelector('.pop')).not.toBeNull();
	});
});
