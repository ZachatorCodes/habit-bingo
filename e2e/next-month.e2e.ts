import { expect, test, type Page } from '@playwright/test';
import {
	boardButtons,
	boardNames,
	buildAndStartCard,
	newMemberWithHabits,
	setClock,
	waitForHydration
} from './fixtures.ts';

// The center square (spec §3.5): complete until the last 7 days of the month, then it asks for
// next month's card. The E2E server's test clock moves "now" (see setClock).

const OCT_20 = '2026-10-20T12:00:00Z';
const OCT_26 = '2026-10-26T12:00:00Z';

/** A new member with an October card started on `iso`. */
async function octoberCard(page: Page, iso: string): Promise<void> {
	await newMemberWithHabits(page, 8);
	await setClock(page, iso);
	await buildAndStartCard(page);
}

/** The center square leads straight to a copy of October's card. */
async function openCopy(page: Page): Promise<void> {
	await expect(page).toHaveURL(/\/card\/build\/board\?for=next$/);
	await waitForHydration(page);
	await expect(page.getByText('Copied from October.')).toBeVisible();
}

const center = (page: Page) => page.locator('main [role="img"][data-state]').nth(4);

test('the center square is free before the last 7 days', async ({ page }) => {
	await octoberCard(page, OCT_20);
	await expect(center(page)).toHaveAttribute('aria-label', 'Free');
	await expect(page.getByRole('link', { name: /Build November's card/ })).toHaveCount(0);
});

test("in the last 7 days the center asks for next month's card", async ({ page }) => {
	await octoberCard(page, OCT_20);
	await setClock(page, OCT_26);
	await page.goto('/card');
	await expect(
		page.getByRole('link', { name: "Build November's card: build next month's card" })
	).toBeVisible();
});

test('building next month from the center square', async ({ page }) => {
	await octoberCard(page, OCT_26);
	await page.getByRole('link', { name: /Build November's card/ }).click();
	await expect(
		page.getByRole('heading', { level: 1, name: 'Your November card · starts November 1' })
	).toBeVisible();
	await openCopy(page);
	await page.getByRole('button', { name: 'Save November card' }).click();
	await expect(page).toHaveURL(/\/card\?planned=1$/);
	await expect(page.getByText('November card saved. It starts November 1.')).toBeVisible();
	// Still October's card on Card; the center now says November is ready.
	await expect(page.getByRole('heading', { level: 1, name: 'October Bingo' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'November ready: complete' })).toBeVisible();
});

test("the center square opens next month's card for editing", async ({ page }) => {
	await octoberCard(page, OCT_26);
	await page.getByRole('link', { name: /Build November's card/ }).click();
	await openCopy(page);
	await page.getByRole('button', { name: 'Save November card' }).click();
	await expect(page).toHaveURL(/\/card\?planned=1$/);

	await page.getByRole('link', { name: 'November ready: complete' }).click();
	await expect(page).toHaveURL(/\/card\/build\/board\?for=next$/);
	await waitForHydration(page);
	await page.getByText('Edit rewards').click();
	await page.getByLabel('First bingo').fill('Pancakes');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page).toHaveURL(/\/card\?saved=1$/);
});

test('next month’s card shows up on the 1st', async ({ page }) => {
	await octoberCard(page, OCT_26);
	await page.getByRole('link', { name: /Build November's card/ }).click();
	await openCopy(page);
	await page.getByRole('button', { name: 'Save November card' }).click();
	await expect(page).toHaveURL(/\/card\?planned=1$/);

	// Review Focus 3: only the current month's card shows, until its month begins.
	await setClock(page, '2026-10-31T12:00:00Z');
	await page.goto('/card');
	await expect(page.getByRole('heading', { level: 1, name: 'October Bingo' })).toBeVisible();
	await setClock(page, '2026-11-01T12:00:00Z');
	await page.goto('/card');
	await expect(page.getByRole('heading', { level: 1, name: 'November Bingo' })).toBeVisible();
});

test('next month is closed before the window', async ({ page }) => {
	await octoberCard(page, OCT_20);
	// Review Focus 1: no way in before the last 7 days.
	await page.goto('/card/next');
	await expect(page).toHaveURL(/\/card$/);
	await page.goto('/card/build?for=next');
	await expect(page).toHaveURL(/\/card$/);
	await page.goto('/card/build/habits?for=next');
	await expect(page).toHaveURL(/\/card$/);
});

test('on the 2nd last month is loggable, on the 4th it is not', async ({ page }) => {
	await octoberCard(page, '2026-10-01T12:00:00Z');
	await setClock(page, '2026-11-02T12:00:00Z');
	await page.goto('/today?day=2026-10-31');
	await waitForHydration(page);
	const link = page.getByRole('link', { name: 'Drink water', exact: true });
	const href = (await link.getAttribute('href'))!;
	await link.click();
	await page.getByLabel('Friday October 30, not logged').click();
	await page.getByRole('button', { name: 'Add one' }).click();
	await expect(page.getByLabel('Friday October 30, 1 logged')).toBeVisible();
	await setClock(page, '2026-11-04T12:00:00Z');
	expect((await page.goto(href))?.status()).toBe(404);
});

test('next month opens as a copy of this one, square by square', async ({ page }) => {
	await octoberCard(page, OCT_26);
	const october = await page
		.locator('main [role="img"][data-state]')
		.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')!.split(':')[0]));
	await page.getByRole('link', { name: /Build November's card/ }).click();
	await openCopy(page);
	expect(await boardNames(page)).toEqual(october.filter((_, i) => i !== 4));
	await expect(page.getByRole('definition')).toHaveText([
		'Ice cream',
		'Movie night',
		'A weekend away'
	]);
});

test('a copy uses the full target from the library', async ({ page }) => {
	await octoberCard(page, '2026-10-26T12:00:00Z');
	await page.goto('/card/next');
	await openCopy(page);
	// October started on the 26th with Go biking (3 a month) shortened.
	await page.getByRole('button', { name: 'Go biking', exact: true }).click();
	await page.getByText('Adjust target').click();
	await expect(page.getByRole('spinbutton', { name: 'Target' })).toHaveValue('3');
	await expect(page.getByText(/Monthly targets are shortened/)).toHaveCount(0);
});

test('an archived habit leaves an empty square to fill', async ({ page }) => {
	await octoberCard(page, OCT_26);
	await page.goto('/me/habits');
	await waitForHydration(page);
	await page.getByRole('button', { name: 'Archive Go biking', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Archive Go biking', exact: true })).toHaveCount(0);
	await page.goto('/card/next');
	await openCopy(page);
	await page.getByRole('button', { name: 'Save November card' }).click();
	await expect(page.getByRole('alert')).toHaveText(/Pick a habit for 1 square\./);
	await expect(page.getByRole('button', { name: 'Pick a habit' })).toBeFocused();
	await page.getByRole('button', { name: 'Surprise me (adds a Quick start habit)' }).click();
	await expect(page.getByRole('button', { name: 'Pick a habit' })).toHaveCount(0);
	expect(await boardNames(page)).not.toContain('Go biking');
	await page.getByRole('button', { name: 'Save November card' }).click();
	await expect(page).toHaveURL(/\/card\?planned=1$/);
});

test("an unfinished copy becomes this month's card", async ({ page }) => {
	await octoberCard(page, OCT_26);
	await page.goto('/card/next');
	await openCopy(page);
	await boardButtons(page).first().click();
	await boardButtons(page).last().click();
	await expect(page.getByRole('status')).toHaveText(/swapped places/);
	const names = await boardNames(page);

	await setClock(page, '2026-11-10T12:00:00Z');
	await page.goto('/card/build');
	await expect(page).toHaveURL(/\/card\/build\/board$/);
	await waitForHydration(page);
	expect(await boardNames(page)).toEqual(names);
	await expect(page.getByText('Monthly targets are shortened for the 21 days left.')).toBeVisible();
	await page.getByRole('button', { name: 'Go biking', exact: true }).click();
	await page.getByText('Adjust target').click();
	await expect(page.getByText('Normally 3')).toBeVisible();
	await page.getByRole('button', { name: 'Start card' }).click();
	await expect(page).toHaveURL(/\/card\?started=1$/);
});

test('two empty squares can be filled one after the other', async ({ page }) => {
	await octoberCard(page, OCT_26);
	await page.goto('/me/habits');
	await waitForHydration(page);
	for (const name of ['Archive Go biking', 'Archive Drink water']) {
		await page.getByRole('button', { name, exact: true }).click();
		await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
	}
	await page.goto('/card/next');
	await openCopy(page);
	const empty = page.getByRole('button', { name: 'Pick a habit' });
	for (const left of [1, 0]) {
		await empty.first().click();
		await page.getByRole('button', { name: /^Surprise me/ }).click();
		await expect(empty).toHaveCount(left);
	}
});

test('start fresh asks first, keeps the rewards, and can go back to the copy', async ({ page }) => {
	await octoberCard(page, OCT_26);
	await page.goto('/card/next');
	await openCopy(page);
	const copy = await boardNames(page);
	await page.getByText('Start fresh', { exact: true }).click();
	await expect(page.getByText('This clears the board. Your rewards stay.')).toBeVisible();
	await page.getByRole('button', { name: 'Clear and start fresh' }).click();
	await expect(page).toHaveURL(/\/card\/build\/size\?for=next$/);
	await waitForHydration(page);

	await page.getByRole('button', { name: 'Copy October instead' }).click();
	await openCopy(page);
	expect(await boardNames(page)).toEqual(copy);

	await page.getByText('Start fresh', { exact: true }).click();
	await page.getByRole('button', { name: 'Clear and start fresh' }).click();
	await expect(page).toHaveURL(/\/card\/build\/size\?for=next$/);
	await waitForHydration(page);
	await page.locator('label').filter({ hasText: '3×3' }).click();
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/card\/build\/habits\?for=next$/);
	await waitForHydration(page);
	const labels = page.locator('label').filter({ has: page.getByRole('checkbox') });
	for (let i = 0; i < 8; i++) await labels.nth(i).click();
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/card\/build\/board\?for=next$/);
	await expect(page.getByText('Copied from October.')).toHaveCount(0);
	await expect(page.getByRole('definition').first()).toHaveText('Ice cream');
	await waitForHydration(page);
	// Going back to the copy brings October's rewards back too, with nothing chosen.
	await page.getByText('Edit rewards').click();
	await page.getByLabel('First bingo').fill('Pancakes');
	await page.getByRole('button', { name: 'Save rewards' }).click();
	await expect(page.getByRole('status')).toHaveText('Rewards saved.');
	await boardButtons(page).first().click();
	await page.getByRole('button', { name: 'Copy October instead' }).click();
	await expect(page.getByText('Copied from October.')).toBeVisible();
	await expect(page.getByRole('definition').first()).toHaveText('Ice cream');
	await expect(page.locator('[aria-pressed="true"]')).toHaveCount(0);
	await page.getByRole('button', { name: 'Save November card' }).click();
	await expect(page).toHaveURL(/\/card\?planned=1$/);
});

test('any builder address leads to the copy when nothing is started', async ({ page }) => {
	await octoberCard(page, OCT_26);
	for (const step of ['size', 'habits', 'board']) {
		await setClock(page, OCT_26);
		await page.goto(`/card/build/${step}?for=next`);
		await openCopy(page);
	}
});
