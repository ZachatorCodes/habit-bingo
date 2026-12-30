import { describe, expect, it } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import PageHeader from './PageHeader.svelte';

const mark = (id: string) =>
	createRawSnippet(() => ({ render: () => `<span data-testid="${id}">A</span>` }));

describe('PageHeader', () => {
	it('renders the title as the page heading and the summary', () => {
		const { container } = render(PageHeader, {
			title: 'Good morning, Zach',
			summary: '3 things to do today'
		});
		expect(container.querySelector('h1')!.textContent).toBe('Good morning, Zach');
		expect(container.querySelector('header p')!.textContent).toBe('3 things to do today');
	});

	it('leaves the summary out when there is none', () => {
		const { container } = render(PageHeader, { title: 'Privacy' });
		expect(container.querySelector('header p')).toBeNull();
	});

	it('puts leading before the title and aside after it', () => {
		const { container } = render(PageHeader, {
			title: 'Zach',
			leading: mark('leading'),
			aside: mark('aside')
		});
		const heading = container.querySelector('h1')!;
		const follows = (a: Element, b: Element) =>
			Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
		expect(follows(container.querySelector('[data-testid="leading"]')!, heading)).toBe(true);
		expect(follows(heading, container.querySelector('[data-testid="aside"]')!)).toBe(true);
	});
});
