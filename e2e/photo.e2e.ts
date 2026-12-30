import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import {
	buildAndStartCard,
	createClimbers,
	expectNoHorizontalScroll,
	joinFrom,
	newMember,
	newMemberWithHabits,
	newMemberWithoutJs,
	testPhoto,
	uploadPhoto,
	waitForHydration
} from './fixtures.ts';

/** The address of the signed-in person's photo, from the Me page. */
const photoOnMe = async (page: Page) => {
	await page.goto('/me');
	return page.locator('img[src^="/photos/"]').first().getAttribute('src');
};

const photoOnMeCount = async (page: Page) => {
	await page.goto('/me');
	return page.locator('img[src^="/photos/"]').count();
};

test('a photo loads for its owner and groupmates, and for nobody else', async ({
	page,
	browser
}) => {
	await newMember(page);
	const { link } = await createClimbers(page);
	expect(await uploadPhoto(page)).toBe(200);
	const url = (await photoOnMe(page))!;
	const { page: mate } = await joinFrom(browser, link);
	for (const viewer of [page, mate]) {
		const response = await viewer.request.get(url);
		expect(response.status()).toBe(200);
		expect(response.headers()).toMatchObject({
			'content-type': 'image/jpeg',
			'cache-control': 'private, max-age=3600'
		});
		expect(await response.body()).toEqual(await testPhoto());
	}

	const strangerContext = await browser.newContext();
	const stranger = await strangerContext.newPage();
	expect((await stranger.request.get(url)).status()).toBe(404);
	await newMember(stranger);
	expect((await stranger.request.get(url)).status()).toBe(404);
	expect((await page.request.get(url.replace(/[^/]+$/, 'made-up'))).status()).toBe(404);
	await strangerContext.close();
	await mate.context().close();
});

test("an upload that isn't the small square is refused", async ({ page }) => {
	await newMember(page);
	expect(await uploadPhoto(page, Buffer.from('not a photo'))).toBe(400);
	expect(await uploadPhoto(page, await testPhoto({ width: 300, height: 300 }))).toBe(400);
	const missing = await page.request.post('/me?/photo&section=avatar', {
		headers: { origin: new URL(page.url()).origin, accept: 'text/html' },
		multipart: { photo: 'just text' }
	});
	expect(missing.status()).toBe(400);
	expect(await photoOnMeCount(page)).toBe(0);
});

test('a photo shows wherever a groupmate sees the person, and the icon if it cannot load', async ({
	page,
	browser
}) => {
	const { username } = await newMemberWithHabits(page, 8);
	const { groupPath, link } = await createClimbers(page);
	await buildAndStartCard(page);
	expect(await uploadPhoto(page)).toBe(200);
	const { page: mate } = await joinFrom(browser, link);
	const photos = mate.locator('main img[src^="/photos/"]:visible');
	const loaded = () =>
		photos.evaluateAll((all) => all.map((img) => (img as HTMLImageElement).naturalWidth));

	for (const [tab, name] of [
		['feed', 'Feed'],
		['leaderboard', 'Leaderboard'],
		['members', 'Members']
	]) {
		await mate.goto(`${groupPath}?tab=${tab}`);
		const inTab = mate.getByRole('region', { name }).locator('img[src^="/photos/"]');
		await expect(inTab.first()).toBeVisible();
		// The page header has one too.
		expect(await photos.count()).toBeGreaterThan(await inTab.count());
		await expect.poll(async () => new Set(await loaded())).toEqual(new Set([256]));
		if (tab === 'feed') {
			// The picture sits on the corner of the post's tile, not under it.
			const badge = (await inTab.first().boundingBox())!;
			const tile = (await inTab.first().locator('xpath=../../../*[1]').boundingBox())!;
			expect(badge.y).toBeLessThan(tile.y + tile.height);
			expect(badge.x).toBeLessThan(tile.x + tile.width);
			expect(badge.x + badge.width).toBeGreaterThan(tile.x + tile.width);
		}
	}
	await mate.goto(`${groupPath}?tab=leaderboard`);
	await mate
		.getByRole('region', { name: 'Leaderboard' })
		.getByRole('link', { name: new RegExp(username) })
		.click();
	await expect(mate).toHaveURL(/\/members\//);
	await expect.poll(loaded).toEqual([256]);

	await mate.route('**/photos/**', (route) => route.abort());
	await mate.reload();
	const avatar = mate.locator('main span', { has: mate.locator('img[src^="/photos/"]') }).last();
	await expect.poll(loaded).toEqual([0]);
	await expect(avatar.locator('svg')).toBeVisible();
	await mate.context().close();
});

/** A picture of two halves: red on the left or top, blue on the other side. */
async function halves(width: number, height: number, split: 'across' | 'down') {
	const across = split === 'across';
	const blue = await testPhoto({
		width: across ? width / 2 : width,
		height: across ? height : height / 2,
		color: 'blue'
	});
	return sharp({ create: { width, height, channels: 3, background: 'red' } })
		.composite([{ input: blue, left: across ? width / 2 : 0, top: across ? 0 : height / 2 }])
		.jpeg()
		.toBuffer();
}

const file = (buffer: Buffer, name = 'me.jpg') => ({ name, mimeType: 'image/jpeg', buffer });
const chooser = (page: Page) => page.getByRole('button', { name: 'Choose a photo' });
const stage = (page: Page) => page.getByRole('application', { name: /Your photo inside a circle/ });
const save = (page: Page) => page.getByRole('button', { name: 'Save photo' });

const openAvatar = async (page: Page) => {
	await page.goto('/me?section=avatar');
	await waitForHydration(page);
};

/** Picks a file the way a person does, and waits for the framing screen. */
async function choose(page: Page, buffer: Buffer) {
	const picking = page.waitForEvent('filechooser');
	await chooser(page).click();
	await (await picking).setFiles(file(buffer));
	await expect(page.getByRole('heading', { name: 'Frame your photo' })).toBeVisible();
	await expect(stage(page)).toBeFocused();
}

/** The color at a spot of the saved photo, as "red" or "blue". */
async function savedColor(page: Page, x: number, y: number) {
	const url = (await photoOnMe(page))!;
	const { data, info } = await sharp(await (await page.request.get(url)).body())
		.raw()
		.toBuffer({ resolveWithObject: true });
	const at = (y * info.width + x) * info.channels;
	return data[at] > data[at + 2] ? 'red' : 'blue';
}

test('frame a photo by dragging, and save it', async ({ page }) => {
	await newMember(page);
	await openAvatar(page);
	await choose(page, await halves(1200, 600, 'across'));
	await expectNoHorizontalScroll(page);
	// Pull the photo right, to bring its red half under the circle.
	const box = (await stage(page).boundingBox())!;
	const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	await page.mouse.move(middle.x, middle.y);
	await page.mouse.down();
	await page.mouse.move(middle.x + box.width, middle.y, { steps: 5 });
	await page.mouse.up();
	await save(page).click();
	await expect(page.getByText('Photo saved.')).toBeFocused();
	expect(await savedColor(page, 240, 128)).toBe('red');
});

test('a sideways phone photo is upright', async ({ page }) => {
	await newMember(page);
	await openAvatar(page);
	const upright = await halves(400, 600, 'down');
	const sideways = await sharp(upright)
		.rotate(-90)
		.withMetadata({ orientation: 6 })
		.jpeg()
		.toBuffer();
	await choose(page, sideways);
	await save(page).click();
	await expect(page.getByText('Photo saved.')).toBeVisible();
	for (const x of [20, 236]) {
		expect(await savedColor(page, x, 20)).toBe('red');
		expect(await savedColor(page, x, 236)).toBe('blue');
	}
});

test('cancel changes nothing, and the same photo can be chosen again', async ({ page }) => {
	await newMember(page);
	await openAvatar(page);
	const photo = await testPhoto();
	for (let i = 0; i < 2; i++) {
		await choose(page, photo);
		await page.getByRole('button', { name: 'Cancel' }).click();
		await expect(chooser(page)).toBeFocused();
	}
	expect(await photoOnMeCount(page)).toBe(0);
});

test("a file that isn't a photo says so", async ({ page }) => {
	await newMember(page);
	await openAvatar(page);
	await page.locator('input[type="file"]').setInputFiles(file(Buffer.from('hello')));
	await expect(page.getByRole('alert')).toHaveText(
		"This photo can't be opened here. Try a JPEG or PNG."
	);
	await choose(page, await testPhoto());
	await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a lost connection keeps the framing', async ({ page }) => {
	await newMember(page);
	await openAvatar(page);
	await choose(page, await testPhoto());
	await page.getByRole('slider', { name: 'Zoom' }).fill('2.5');
	await page.context().setOffline(true);
	await save(page).click();
	await expect(page.getByRole('alert')).toHaveText(
		'Not saved. Check your connection and try again.'
	);
	await expect(page.getByRole('slider', { name: 'Zoom' })).toHaveValue('2.5');
	await page.context().setOffline(false);
	await save(page).click();
	await expect(page.getByText('Photo saved.')).toBeVisible();
});

test('a double press saves once', async ({ page }) => {
	await newMember(page);
	await openAvatar(page);
	await choose(page, await testPhoto());
	let saves = 0;
	page.on('request', (request) => {
		if (request.method() === 'POST' && request.url().includes('?/photo')) saves++;
	});
	await save(page).dblclick();
	await expect(page.getByText('Photo saved.')).toBeVisible();
	expect(saves).toBe(1);
});

test('removing the photo brings the icon back, and an icon replaces the photo', async ({
	page
}) => {
	await newMember(page);
	await uploadPhoto(page);
	await openAvatar(page);
	// The icon isn't what people see now, so none is marked as chosen.
	await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
	await page.getByRole('button', { name: 'Remove photo' }).click();
	await expect(page.getByText('Photo removed.')).toBeFocused();
	await expect(page.getByRole('radio', { checked: true })).toHaveCount(1);
	await expect(page.getByRole('button', { name: 'Remove photo' })).toHaveCount(0);

	await uploadPhoto(page);
	await openAvatar(page);
	await page
		.locator('label')
		.filter({ has: page.getByRole('radio', { name: 'Cactus', exact: true }) })
		.click();
	await page.getByRole('button', { name: 'Save avatar' }).click();
	await expect(page.getByText('Avatar saved.')).toBeFocused();
	expect(await photoOnMeCount(page)).toBe(0);
});

test('a photo can be framed with the keyboard alone', async ({ page }) => {
	await newMember(page);
	await openAvatar(page);
	const picking = page.waitForEvent('filechooser');
	await chooser(page).focus();
	await page.keyboard.press('Enter');
	await (await picking).setFiles(file(await halves(1200, 600, 'across')));
	await expect(stage(page)).toBeFocused();
	for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowRight');
	await page.keyboard.press('Tab');
	await page.keyboard.press('ArrowRight');
	await expect(page.getByRole('slider', { name: 'Zoom' })).not.toHaveValue('1');
	await page.keyboard.press('Tab');
	await expect(save(page)).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page.getByText('Photo saved.')).toBeFocused();
	expect(await savedColor(page, 16, 128)).toBe('blue');
});

test('without JavaScript there are icons and Remove photo, but no Choose a photo', async ({
	browser
}) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	await newMemberWithoutJs(page);
	await uploadPhoto(page);
	await page.goto('/me?section=avatar');
	await expect(chooser(page)).toHaveCount(0);
	await page.getByRole('button', { name: 'Remove photo' }).click();
	await expect(page.getByText('Photo removed.')).toBeVisible();
	await uploadPhoto(page);
	await page.goto('/me?section=avatar');
	await page
		.locator('label')
		.filter({ has: page.getByRole('radio', { name: 'Cactus', exact: true }) })
		.click();
	await page.getByRole('button', { name: 'Save avatar' }).click();
	await expect(page.getByText('Avatar saved.')).toBeVisible();
	expect(await photoOnMeCount(page)).toBe(0);
	await context.close();
});

/** Holds photo saves until released. */
async function holdSaves(page: Page) {
	let release = () => {};
	const held = new Promise<void>((done) => (release = done));
	await page.route(/\?\/photo/, async (route) => {
		await held;
		await route.continue();
	});
	return () => release();
}

test('a save in progress says so, and cannot be cancelled halfway', async ({ page }) => {
	await newMember(page);
	await openAvatar(page);
	await choose(page, await testPhoto());
	const release = await holdSaves(page);
	await save(page).click();
	await expect(page.getByRole('button', { name: 'Saving…' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Cancel' })).toBeDisabled();
	release();
	await expect(page.getByText('Photo saved.')).toBeFocused();
});

test('leaving while a photo saves stays on the page left for', async ({ page }) => {
	const errors: Error[] = [];
	page.on('pageerror', (error) => errors.push(error));
	await newMember(page);
	await openAvatar(page);
	await choose(page, await testPhoto());
	const release = await holdSaves(page);
	await save(page).click();
	await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Me' }).click();
	await expect(page).toHaveURL(/\/me$/);
	release();
	await expect(page.locator('main img[src^="/photos/"]').first()).toBeVisible();
	await expect(page).toHaveURL(/\/me$/);
	expect(errors).toEqual([]);
});

test('only the latest message shows', async ({ page }) => {
	await newMember(page);
	await openAvatar(page);
	await choose(page, await testPhoto());
	await save(page).click();
	await expect(page.getByText('Photo saved.')).toBeVisible();
	await choose(page, await testPhoto());
	await page.getByRole('button', { name: 'Cancel' }).click();
	await expect(chooser(page)).toBeFocused();
	await expect(page.getByText('Photo saved.')).toHaveCount(0);

	await page.locator('input[type="file"]').setInputFiles(file(Buffer.from('hello')));
	await expect(page.getByRole('alert')).toBeVisible();
	await page.getByRole('button', { name: 'Remove photo' }).click();
	await expect(page.getByText('Photo removed.')).toBeVisible();
	await expect(page.getByRole('alert')).toHaveCount(0);

	await page.locator('input[type="file"]').setInputFiles(file(Buffer.from('hello')));
	await expect(page.getByRole('alert')).toBeVisible();
	await page.getByRole('button', { name: 'Save avatar' }).click();
	await expect(page.getByText('Avatar saved.')).toBeVisible();
	await expect(page.getByRole('alert')).toHaveCount(0);
});

test('saving with no icon picked moves focus to the problem', async ({ page }) => {
	await newMember(page);
	await uploadPhoto(page);
	await openAvatar(page);
	await page.getByRole('button', { name: 'Save avatar' }).click();
	await expect(page.getByText('Pick one of the avatars.')).toBeVisible();
	await expect(page.getByRole('radiogroup')).toBeFocused();
});

test('the photo chosen last is the one framed, however slowly the first opens', async ({
	page
}) => {
	await page.addInitScript(() => {
		const open = window.createImageBitmap.bind(window) as (file: Blob) => Promise<ImageBitmap>;
		let first = true;
		window.createImageBitmap = (async (file: Blob) => {
			const slow = first;
			first = false;
			if (slow) await new Promise((done) => setTimeout(done, 1500));
			return open(file);
		}) as typeof window.createImageBitmap;
	});
	await newMember(page);
	await openAvatar(page);
	const input = page.locator('input[type="file"]');
	await input.setInputFiles(file(await testPhoto({ color: 'blue' })));
	await expect(page.getByRole('button', { name: 'Opening…' })).toBeVisible();
	await input.setInputFiles(file(await testPhoto({ color: 'red' })));
	await expect(stage(page)).toBeFocused();
	await page.waitForTimeout(1800);
	await save(page).click();
	await expect(page.getByText('Photo saved.')).toBeVisible();
	expect(await savedColor(page, 128, 128)).toBe('red');
});

test('a lost connection keeps the page when removing a photo', async ({ page }) => {
	await newMember(page);
	await uploadPhoto(page);
	await openAvatar(page);
	await page.context().setOffline(true);
	await page.getByRole('button', { name: 'Remove photo' }).click();
	await expect(page.getByRole('alert')).toHaveText(
		'Not saved. Check your connection and try again.'
	);
	await page.context().setOffline(false);
});
