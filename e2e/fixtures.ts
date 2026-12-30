import { expect, type Browser, type Page } from '@playwright/test';
import sharp from 'sharp';

/** Waits for the page to hydrate, so enhanced forms do not fall back to a native POST. */
export async function waitForHydration(page: Page): Promise<void> {
	await page.locator('html[data-hydrated="true"]').waitFor({ state: 'attached' });
}

/** Signs in through the /signin form. */
export async function signIn(page: Page, username: string, password: string): Promise<void> {
	await page.goto('/signin');
	await waitForHydration(page);
	await page.getByLabel('Username').fill(username);
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Sign in' }).click();
}

/**
 * Signs up a brand-new member through /join/E2E-OPEN and finishes onboarding, leaving the page
 * signed in. Returns the username so tests can sign in again elsewhere.
 */
export async function newMember(page: Page): Promise<{ username: string; password: string }> {
	const username = uniqueUsername();
	const password = 'a long new password 1';
	await page.goto('/join/E2E-OPEN');
	await waitForHydration(page);
	await page.getByLabel('Username').fill(username);
	await page.getByLabel('Display name').fill('Habit Tester');
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Create account' }).click();
	await page.waitForURL(/\/onboarding$/);
	await waitForHydration(page);
	await page.getByRole('button', { name: "Let's go" }).click();
	await page.waitForURL((url) => !url.pathname.startsWith('/onboarding'));
	return { username, password };
}

/** `newMember` for a context with JavaScript disabled: plain form posts, no hydration to wait for. */
export async function newMemberWithoutJs(
	page: Page
): Promise<{ username: string; password: string }> {
	const username = uniqueUsername();
	const password = 'a long new password 1';
	await page.goto('/join/E2E-OPEN');
	await page.getByLabel('Username').fill(username);
	await page.getByLabel('Display name').fill('Habit Tester');
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Create account' }).click();
	await page.waitForURL(/\/onboarding$/);
	await page.getByRole('button', { name: "Let's go" }).click();
	await page.waitForURL((url) => !url.pathname.startsWith('/onboarding'));
	return { username, password };
}

/**
 * `newMember`, then adds the first `count` Quick start suggestions (at most 10) to the habit
 * library, so a card can be built right away.
 */
export async function newMemberWithHabits(
	page: Page,
	count: number
): Promise<{ username: string; password: string }> {
	const member = await newMember(page);
	await page.goto('/me/habits?welcome=1');
	await waitForHydration(page);
	const labels = await page
		.getByRole('button', { name: /^Add / })
		.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? ''));
	for (const label of labels.slice(0, count)) {
		await page.getByRole('button', { name: label, exact: true }).click();
		await page.getByRole('button', { name: `${label.slice(4)} added`, exact: true }).waitFor();
	}
	return member;
}

/** A username no other test uses: `e2e_` and 8 random lowercase letters or digits. */
export function uniqueUsername(): string {
	const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
	const bytes = crypto.getRandomValues(new Uint8Array(8));
	return 'e2e_' + Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

/** Moves the app's clock for this browser context (the E2E server honours the cookie). */
export async function setClock(page: Page, iso: string): Promise<void> {
	await page
		.context()
		.addCookies([{ name: 'hb_test_now', value: iso, url: 'http://localhost:4173' }]);
}

/** Builds a card up to the board: picks the size, then the first habits in the list. */
export async function buildToBoard(page: Page, query = '', size: 3 | 5 = 3): Promise<void> {
	await page.goto(`/card/build${query}`);
	await expect(page).toHaveURL(
		(url) => url.pathname === '/card/build/size' && url.search === query
	);
	await waitForHydration(page);
	await page
		.locator('label')
		.filter({ has: page.getByRole('radio', { name: `${size}×${size}` }) })
		.click();
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL((url) => url.pathname === '/card/build/habits');
	await waitForHydration(page);
	const labels = page.locator('label').filter({ has: page.getByRole('checkbox') });
	for (let i = 0; i < size * size - 1; i++) await labels.nth(i).click();
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(
		(url) => url.pathname === '/card/build/board' && url.search === query
	);
	await waitForHydration(page);
}

export async function fillRewards(page: Page): Promise<void> {
	await page.getByLabel('First bingo').fill('Ice cream');
	await page.getByLabel(/^\d+ squares$/).fill('Movie night');
	await page.getByLabel('Blackout').fill('A weekend away');
}

/** Builds and starts a 3×3 card from the first 8 habits (needs `newMemberWithHabits`). */
export async function buildAndStartCard(page: Page): Promise<void> {
	await buildToBoard(page);
	await fillRewards(page);
	await page.getByRole('button', { name: 'Start card' }).click();
	await page.waitForURL(/\/card\?started=1$/);
}

/** The board's squares while building: buttons in board order, without the center. */
export const boardButtons = (page: Page) =>
	page.getByRole('form', { name: 'Your board' }).getByRole('button');

/** The habit names on the board being built, in board order without the center. */
export const boardNames = (page: Page) =>
	boardButtons(page).evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')!));

/** Fails when the page scrolls sideways. */
export async function expectNoHorizontalScroll(page: Page): Promise<void> {
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - window.innerWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
}

/** Unfolds one of Today's folded sections (More you can do, Done, Log a slip) unless it is open. */
export async function openSection(page: Page, name: string): Promise<void> {
	const details = page.getByRole('region', { name }).locator('details');
	if (await details.evaluate((el: HTMLDetailsElement) => !el.open)) {
		await details.locator('summary').click();
	}
}

/** A creates "Climbers" and returns its path and invite link. */
export async function createClimbers(page: Page): Promise<{ groupPath: string; link: string }> {
	await page.goto('/groups/new');
	await waitForHydration(page);
	await page.getByRole('textbox', { name: 'Name' }).fill('Climbers');
	await page.getByRole('button', { name: 'Create group' }).click();
	await expect(page.getByRole('heading', { level: 1, name: /Climbers/ })).toBeVisible();
	const groupPath = new URL(page.url()).pathname;
	await page.goto(`${groupPath}?tab=members`);
	return { groupPath, link: await page.getByRole('textbox', { name: 'Invite link' }).inputValue() };
}

/** A new member in their own browser, who joins through the link. */
export async function joinFrom(browser: Browser, link: string, js = true) {
	const context = await browser.newContext({ javaScriptEnabled: js });
	const page = await context.newPage();
	const member = js ? await newMember(page) : await newMemberWithoutJs(page);
	await page.goto(link);
	if (js) await waitForHydration(page);
	await page.getByRole('button', { name: 'Join', exact: true }).click();
	await expect(page).toHaveURL(/\/groups\/[^/]+$/);
	return { page, member };
}

/** A plain JPEG, 256 × 256 unless told otherwise; `orientation` is the EXIF rotation tag. */
export async function testPhoto({
	width = 256,
	height = 256,
	color = 'tomato',
	orientation
}: {
	width?: number;
	height?: number;
	color?: string;
	orientation?: number;
} = {}): Promise<Buffer> {
	const picture = sharp({ create: { width, height, channels: 3, background: color } }).jpeg();
	return (orientation ? picture.withMetadata({ orientation }) : picture).toBuffer();
}

/** Posts a file to the photo form as it is, without the framing screen. Returns the status. */
export async function uploadPhoto(page: Page, photo?: Buffer): Promise<number> {
	const response = await page.request.post('/me?/photo&section=avatar', {
		headers: { origin: new URL(page.url()).origin, accept: 'text/html' },
		multipart: {
			photo: { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: photo ?? (await testPhoto()) }
		}
	});
	return response.status();
}
