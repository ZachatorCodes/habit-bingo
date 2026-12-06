import { describe, expect, it } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import Hero from './Hero.svelte';

describe('Hero', () => {
	it('renders the title as the page heading and the summary', () => {
		const { container } = render(Hero, {
			title: 'Good morning, Zach',
			summary: '3 things to do today'
		});
		expect(container.querySelector('h1')!.textContent).toBe('Good morning, Zach');
		expect(container.textContent).toContain('3 things to do today');
	});

	it('puts the avatar before the title, so it sits to its left on phones', () => {
		const avatar = createRawSnippet(() => ({
			render: () => '<span data-testid="avatar">A</span>'
		}));
		const { container } = render(Hero, { title: 'Zach', avatar });
		const icon = container.querySelector('[data-testid="avatar"]')!;
		const heading = container.querySelector('h1')!;
		expect(icon.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(getComputedStyle(icon.parentElement!).flexDirection).toBe('row');
	});
});
