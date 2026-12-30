import { expect, test, type Page } from '@playwright/test';
import {
	buildAndStartCard,
	createClimbers,
	joinFrom,
	newMember,
	newMemberWithHabits,
	testPhoto,
	uploadPhoto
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
	await expect(avatar.locator('svg')).toBeVisible();
	await mate.context().close();
});
