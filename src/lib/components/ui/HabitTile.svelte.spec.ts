import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import HabitTile from './HabitTile.svelte';

const tile = (props: object) =>
	render(HabitTile, { icon: 'drop', category: 'health', ...props }).container
		.firstElementChild as HTMLElement;

it("shows the icon on its type's full color, hidden from screen readers", () => {
	const el = tile({});
	expect(el.className).toContain('type-health');
	expect(el.getAttribute('aria-hidden')).toBe('true');
	expect(el.querySelector<HTMLElement>('[data-fill]')!.dataset.fill).toBe('100');
	expect(el.querySelector('svg')).not.toBeNull();
	expect(getComputedStyle(el).width).toBe('52px');
});

it('fills by progress, takes a size, and is gray without a type', () => {
	const el = tile({ category: null, progress: 0.4, size: 40 });
	expect(el.className).toContain('type-other');
	expect(el.querySelector<HTMLElement>('[data-fill]')!.dataset.fill).toBe('40');
	expect(getComputedStyle(el).width).toBe('40px');
});
