import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import StateBadge from './StateBadge.svelte';

it.each(['complete', 'held', 'atRisk', 'lost'] as const)('%s has a hidden icon badge', (state) => {
	const badge = render(StateBadge, { state }).container.querySelector('[data-badge]')!;
	expect(badge.getAttribute('data-badge')).toBe(state);
	expect(badge.getAttribute('aria-hidden')).toBe('true');
	expect(badge.querySelector('svg')).not.toBeNull();
});

it.each(['empty', 'inProgress', 'free', 'buildNext'] as const)('%s has none', (state) => {
	expect(render(StateBadge, { state }).container.querySelector('[data-badge]')).toBeNull();
});
