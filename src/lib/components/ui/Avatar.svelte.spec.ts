import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Avatar from './Avatar.svelte';

// A real picture: a made-up address would make the test server try to load the page behind it.
const PHOTO = 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=';

describe('Avatar', () => {
	it('lays the photo over the icon, so the icon shows if the photo cannot load', async () => {
		const { container } = await render(Avatar, { icon: 'cat', photo: PHOTO });
		const img = container.querySelector('img')!;
		expect(img.getAttribute('src')).toBe(PHOTO);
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
