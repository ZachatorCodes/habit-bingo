import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Avatar from './Avatar.svelte';

describe('Avatar', () => {
	it('lays the photo over the icon, so the icon shows if the photo cannot load', async () => {
		const { container } = await render(Avatar, { icon: 'cat', photo: '/photos/ana/v1' });
		const img = container.querySelector('img')!;
		expect(img.getAttribute('src')).toBe('/photos/ana/v1');
		expect(img.getAttribute('alt')).toBe('');
		expect(container.querySelector('svg')).not.toBeNull();
		await expect.element(page.getByRole('img')).not.toBeInTheDocument();
	});

	it('has only the icon without a photo', async () => {
		const { container } = await render(Avatar, { icon: 'cat', photo: null });
		expect(container.querySelector('img')).toBeNull();
		expect(container.querySelector('svg')).not.toBeNull();
	});
});
