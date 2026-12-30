import { expect, test, type Browser, type Page } from '@playwright/test';
import {
	newMember,
	newMemberWithHabits,
	openSection,
	setClock,
	buildAndStartCard,
	waitForHydration
} from './fixtures.ts';

// The first 8 Quick start habits: Finish a book, Go biking, Call an old friend (month); Meditate, Power
// clean (2 days a week); Scoop the litter box (every day); Drink water (8 a day); Eat out (a limit).
// The card starts on Sunday Oct 18 and "today" is Tuesday Oct 20, so nothing is lost yet: a daily habit
// is lost once a day more than 3 days back was missed. Weeks start on Sunday here.
const OCT_18 = '2026-10-18T12:00:00Z';
const OCT_15 = '2026-10-15T12:00:00Z';
const OCT_20 = '2026-10-20T12:00:00Z';

/** A member whose card started Oct 18, looking at Today on Oct 20. */
async function onToday(page: Page, from = OCT_18, to = OCT_20): Promise<void> {
	await newMemberWithHabits(page, 8);
	await setClock(page, from);
	await buildAndStartCard(page);
	await setClock(page, to);
	await page.goto('/today');
	await waitForHydration(page);
}

const section = (page: Page, name: string) =>
	page.getByRole('region', { name }).getByRole('listitem');

test('a new card fills the Today sections', async ({ page }) => {
	await onToday(page);
	await expect(
		page.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening), / })
	).toBeVisible();
	await expect(section(page, 'Do today')).toHaveCount(2);
	await expect(page.locator('main header').getByText('2 things to do today')).toBeVisible();
	await expect(page.getByRole('region', { name: 'Due soon' })).toHaveCount(0);
	await expect(page.getByText('More you can do (5)')).toBeVisible();
	await expect(section(page, 'More you can do')).toHaveCount(0); // folded
	await openSection(page, 'More you can do');
	await expect(section(page, 'More you can do')).toHaveCount(5);
	await openSection(page, 'Log a slip');
	await expect(section(page, 'Log a slip')).toHaveCount(1);
	await expect(section(page, 'Do today').filter({ hasText: 'Drink water' })).toContainText(
		'0/8 today'
	);
	// Tuesday through Saturday (the week starts Sunday) is 5 days.
	await expect(section(page, 'More you can do').filter({ hasText: 'Meditate' })).toContainText(
		'2 more · 5 days left'
	);
	// The nav's Card tab leads to the card; the header has no card link.
	await expect(page.locator('main header').getByRole('link')).toHaveCount(0);
});

test('a double tap on + logs once', async ({ page }) => {
	await onToday(page);
	let posts = 0;
	page.on('request', (r) => {
		if (r.method() === 'POST' && r.url().includes('/log')) posts++;
	});
	await page.getByRole('button', { name: 'Log Drink water' }).dblclick();
	const row = section(page, 'Do today').filter({ hasText: 'Drink water' });
	await expect(row).toContainText('1/8 today');
	await page.waitForLoadState('networkidle');
	expect(posts).toBe(1);
});

test('logging moves a day habit to Done and back with undo', async ({ page }) => {
	await onToday(page);
	await page.getByRole('button', { name: 'Log Scoop the litter box' }).click();
	await expect(page.getByText('Done (1)')).toBeVisible();
	await openSection(page, 'Done');
	await expect(section(page, 'Done')).toContainText('1/1 today');
	await page.getByRole('button', { name: 'Undo one Scoop the litter box' }).click();
	await expect(section(page, 'Do today').filter({ hasText: 'Scoop the litter box' })).toContainText(
		'0/1 today'
	);
});

test('an earlier day lists what is not finished, and logging there counts', async ({ page }) => {
	await onToday(page);
	await page
		.getByRole('navigation', { name: 'Day' })
		.getByRole('link', { name: 'Yesterday' })
		.click();
	await expect(page).toHaveURL(/\/today\?day=2026-10-19$/);
	await waitForHydration(page);
	// The summary stays about today.
	await expect(page.locator('main header').getByText('2 things to do today')).toBeVisible();
	await expect(page.getByRole('region', { name: 'Do today' })).toHaveCount(0);
	const rows = section(page, 'Not finished');
	await expect(rows).toHaveCount(7);
	// Daily first, then weekly, then monthly; the board is shuffled within each.
	await expect(rows.nth(0)).toContainText(/Scoop the litter box|Drink water/);
	await expect(rows.nth(2)).toContainText(/Meditate|Power clean/);
	await expect(rows.nth(4)).toContainText(/Finish a book|Go biking|Call an old friend/);
	await page.getByRole('button', { name: 'Log Drink water' }).click();
	await expect(page).toHaveURL(/\/today\?day=2026-10-19$/);
	await expect(rows.filter({ hasText: 'Drink water' })).toContainText('1/8 on Monday');
});

test('the 4th day back is not offered and a post before the card started is refused', async ({
	page,
	baseURL
}) => {
	await onToday(page, OCT_15);
	const days = page.getByRole('navigation', { name: 'Day' }).getByRole('link');
	await expect(days).toHaveText(['Today', 'Yesterday', 'Sun', 'Sat']);
	await page.goto('/today?day=2026-10-16');
	await expect(
		page.getByRole('navigation', { name: 'Day' }).getByRole('link', { name: 'Today' })
	).toHaveAttribute('aria-current', 'date');

	const squareId = await page.locator('input[name="squareId"]').first().inputValue();
	const response = await page.request.post('/today?/log', {
		headers: { origin: baseURL! },
		form: { squareId, date: '2026-10-14' }
	});
	expect(response.status()).toBe(400);
	const foreign = await page.request.post('/today?/log', {
		headers: { origin: baseURL! },
		form: { squareId: 'not-a-square', date: '2026-10-20' }
	});
	expect(foreign.status()).toBe(404);
});

test('done for today opens More, and undo in Done brings a habit back', async ({ page }) => {
	await onToday(page);
	await page.getByRole('button', { name: 'Log Scoop the litter box' }).click();
	for (let i = 0; i < 8; i++) {
		await page.getByRole('button', { name: 'Log Drink water' }).click();
		// The 8th moves it to Done.
		if (i < 7) await expect(page.getByText(`${i + 1}/8 today`)).toBeVisible();
	}
	// Once in the header, once where the list was.
	await expect(page.getByText("You're done for today", { exact: true })).toHaveCount(2);
	await expect(section(page, 'More you can do')).toHaveCount(5);
	await openSection(page, 'Done');
	await page.getByRole('button', { name: 'Undo one Drink water' }).click();
	await expect(section(page, 'Do today')).toContainText('7/8 today');
	await expect(page.locator('main header').getByText('1 thing to do today')).toBeVisible();
	// More never closes by itself.
	await expect(section(page, 'More you can do')).toHaveCount(5);
});

test('a weekly habit moves up as its days run out', async ({ page }) => {
	await onToday(page);
	const at = async (day: string) => {
		await setClock(page, `2026-10-${day}T12:00:00Z`);
		await page.goto('/today');
		await waitForHydration(page);
	};
	const meditate = (name: string) => section(page, name).filter({ hasText: 'Meditate' });
	const log = () => page.getByRole('button', { name: 'Log Meditate' }).click();

	// The week ends on Saturday the 24th.
	await at('22');
	await expect(meditate('Due soon')).toContainText('2 more by Saturday, 1 day to spare');
	await at('23');
	await expect(meditate('Do today')).toContainText('2 more by Saturday, do it today');
	await log();
	await expect(meditate('Due soon')).toContainText('1 more tomorrow');
	await at('24');
	await expect(meditate('Do today')).toContainText('1 more today');
	await log();
	await expect(page.getByText(/^Done \(\d\)$/)).toBeVisible();
	await openSection(page, 'Done');
	await expect(meditate('Done')).toContainText('2 of 2 this week');
});

test('a lost habit waits in More and can still be logged', async ({ page }) => {
	// Oct 18 was missed more than 3 days ago.
	await onToday(page, OCT_18, '2026-10-22T12:00:00Z');
	await openSection(page, 'More you can do');
	const water = section(page, 'More you can do').filter({ hasText: 'Drink water' });
	await expect(water.getByRole('img', { name: 'Drink water: lost' })).toBeVisible();
	await page.getByRole('button', { name: 'Log Drink water' }).click();
	await expect(water).toContainText('1/8 today');
});

test('folded sections open and log without JavaScript', async ({ page, browser }) => {
	await onToday(page);
	const noJs = await withoutJs(browser, page);
	await noJs.goto('/today');
	await openSection(noJs, 'Log a slip');
	await noJs.getByRole('button', { name: 'Log Eat out' }).click();
	await openSection(noJs, 'Log a slip');
	await expect(section(noJs, 'Log a slip')).toContainText('1 of');
	await noJs.context().close();
});

test("on the 1st–3rd, last month's last days can still be logged", async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await setClock(page, OCT_15);
	await buildAndStartCard(page);
	await setClock(page, '2026-11-01T12:00:00Z');
	await page.goto('/today');
	await waitForHydration(page);
	// No November card yet: build one, or finish October.
	await expect(page.getByRole('link', { name: 'Build one' })).toBeVisible();
	const days = page.getByRole('navigation', { name: 'Day' }).getByRole('link');
	await expect(days).toHaveText(['Yesterday', 'Fri', 'Thu']);
	await page.getByRole('button', { name: 'Log Drink water' }).click();
	await expect(section(page, 'Not finished').filter({ hasText: 'Drink water' })).toContainText(
		'1/8 on Saturday'
	);

	await setClock(page, '2026-11-04T12:00:00Z');
	await page.goto('/today');
	await expect(page.getByRole('link', { name: 'Build one' })).toBeVisible();
	await expect(page.getByRole('navigation', { name: 'Day' })).toHaveCount(0);
});

test('heads up points at what needs doing today', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await setClock(page, OCT_15);
	await buildAndStartCard(page);
	// Oct 16: the two daily habits weren't logged on Oct 15, which can still be backfilled.
	await setClock(page, '2026-10-16T12:00:00Z');
	await page.goto('/today');
	await waitForHydration(page);
	const region = page.getByRole('region', { name: 'Heads up' });
	const headsUp = region.getByRole('link');
	// One line until the rest is asked for.
	await expect(headsUp).toHaveCount(1);
	await region.getByText(/^\d more$/).click();
	// The board is shuffled, so the two can come in either order, and a "keep it up" bingo nudge
	// may join them when on-track squares line up with the center.
	for (const name of ['Scoop the litter box', 'Drink water']) {
		await expect(
			headsUp.filter({ hasText: `You didn't log ${name} yesterday: still time` })
		).toHaveCount(1);
	}
	await headsUp.filter({ hasText: 'Scoop the litter box' }).click();
	await expect(page).toHaveURL(/\/today\?day=2026-10-15$/);
	// Only today's view has it.
	await expect(page.getByRole('region', { name: 'Heads up' })).toHaveCount(0);
});

test('heads up opens without JavaScript', async ({ page, browser }) => {
	await newMemberWithHabits(page, 8);
	await setClock(page, OCT_15);
	await buildAndStartCard(page);
	await setClock(page, '2026-10-16T12:00:00Z');
	const noJs = await withoutJs(browser, page);
	await noJs.goto('/today');
	const region = noJs.getByRole('region', { name: 'Heads up' });
	await region.getByText(/^\d more$/).click();
	expect(await region.getByRole('link').count()).toBeGreaterThanOrEqual(2);
});

test('no card yet', async ({ page }) => {
	await newMember(page);
	await page.goto('/today');
	await expect(page.getByText('No card yet', { exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Build one' })).toBeVisible();
});

async function withoutJs(browser: Browser, page: Page): Promise<Page> {
	const context = await browser.newContext({ javaScriptEnabled: false });
	await context.addCookies(await page.context().cookies());
	return context.newPage();
}

test('Today works without JavaScript', async ({ page, browser }) => {
	await onToday(page);
	const noJs = await withoutJs(browser, page);
	await noJs.goto('/today');
	await noJs.getByRole('button', { name: 'Log Drink water' }).click();
	await expect(noJs.getByText('1/8 today')).toBeVisible();
	await noJs.getByRole('button', { name: 'Undo one Drink water' }).click();
	await expect(noJs.getByText('0/8 today')).toBeVisible();
	await noJs.context().close();
});

test('logging updates instantly and survives a reload', async ({ page }) => {
	await onToday(page);
	// Hold the server's answer: the row must change before it arrives.
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	const isLog = (url: URL) => url.pathname === '/today' && url.search.startsWith('?/log');
	await page.route(isLog, async (route) => {
		await held;
		await route.continue();
	});
	const water = section(page, 'Do today').filter({ hasText: 'Drink water' });
	await page.getByRole('button', { name: 'Log Drink water' }).click();
	await expect(water).toContainText('1/8 today');
	const answered = page.waitForResponse((response) => isLog(new URL(response.url())));
	release();
	await answered;
	await page.unroute(isLog);
	await page.reload();
	await expect(section(page, 'Do today').filter({ hasText: 'Drink water' })).toContainText(
		'1/8 today'
	);
});

test('a refused log rolls back with a message', async ({ page }) => {
	await onToday(page);
	// The clock steps back a day, so the page's "today" is now a day that has not happened.
	await setClock(page, '2026-10-19T12:00:00Z');
	const water = section(page, 'Do today').filter({ hasText: 'Drink water' });
	await page.getByRole('button', { name: 'Log Drink water' }).click();
	await expect(page.getByRole('status')).toContainText(
		"You can log any day of this card's month, up to today."
	);
	await expect(water).toContainText('0/8 today');
});

test('a Today row opens the habit pop-up and stays on Today', async ({ page }) => {
	await onToday(page);
	const link = page.getByRole('link', { name: 'Drink water', exact: true });
	const popUp = page.getByRole('dialog', { name: 'Drink water' });
	await link.click();
	await expect(popUp).toBeVisible();
	await expect(page).toHaveURL(/\/today$/);
	await expect(page.locator('nav a[aria-current="page"]')).toContainText('Today');
	await page.keyboard.press('Escape');
	await expect(popUp).toBeHidden();
	await expect(link).toBeFocused();

	await link.click();
	await expect(popUp).toBeVisible();
	await page.goBack();
	await expect(popUp).toBeHidden();
	await expect(page).toHaveURL(/\/today$/);

	await link.click();
	await expect(popUp).toBeVisible();
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Do today' })).toBeVisible();
	await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('the pop-up logs the day being viewed', async ({ page }) => {
	await onToday(page);
	await page.goto('/today?day=2026-10-19');
	await waitForHydration(page);
	await page.getByRole('link', { name: 'Drink water', exact: true }).click();
	const popUp = page.getByRole('dialog', { name: 'Drink water' });
	await popUp.getByRole('button', { name: 'Add one' }).click();
	await expect(popUp.getByLabel('Monday October 19, 1 logged')).toBeVisible();
	await popUp.getByRole('button', { name: 'Close' }).click();
	await expect(section(page, 'Not finished').filter({ hasText: 'Drink water' })).toContainText(
		'1/8 on Monday'
	);
	await expect(page).toHaveURL(/\/today\?day=2026-10-19$/);
});

test('a habit finished in the pop-up moves to Done when it closes', async ({ page }) => {
	await onToday(page);
	await page.getByRole('link', { name: 'Scoop the litter box', exact: true }).click();
	const popUp = page.getByRole('dialog', { name: 'Scoop the litter box' });
	await popUp.getByRole('button', { name: 'Add one' }).click();
	await expect(popUp.getByLabel('Tuesday October 20, 1 logged')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByText('Done (1)')).toBeVisible();
	// Done is folded, so focus goes to the top of the list.
	await expect(page.locator('[data-today-top]')).toBeFocused();
});

test('a heads up line about a habit opens its pop-up', async ({ page }) => {
	// The week ending Saturday needs 2 days and has none, so only a missed day saves it.
	await onToday(page, OCT_18, '2026-10-24T12:00:00Z');
	const region = page.getByRole('region', { name: 'Heads up' });
	await region
		.getByRole('link', { name: /^(Meditate|Power clean): log a missed day/ })
		.first()
		.click();
	await expect(page.getByRole('dialog', { name: /Meditate|Power clean/ })).toBeVisible();
	await expect(page).toHaveURL(/\/today$/);
});

test('reduced motion: no confetti canvas', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await onToday(page);
	await page.getByRole('button', { name: 'Log Drink water' }).click();
	await expect(page.getByText('1/8 today')).toBeVisible();
	await expect(page.locator('body > canvas')).toHaveCount(0);
});

test('a log bursts confetti', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await onToday(page);
	await page.getByRole('button', { name: 'Log Drink water' }).click();
	await expect(page.locator('body > canvas')).toHaveCount(1);
});

test('the optimistic view follows the row after several taps', async ({ page }) => {
	await onToday(page);
	const biking = section(page, 'Do today').filter({ hasText: 'Drink water' });
	// Each log is answered (and the page reloaded) before the next tap.
	for (const text of ['1/8 today', '2/8 today']) {
		const logged = page.waitForResponse((r) => r.url().includes('/today/__data.json'));
		await page.getByRole('button', { name: 'Log Drink water' }).click();
		await logged;
		await expect(biking).toContainText(text);
	}
	// Drink water (8 a day) can't complete in two taps, so no BINGO interrupts. Hold the undo:
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	const isUnlog = (url: URL) => url.pathname === '/today' && url.search.startsWith('?/unlog');
	await page.route(isUnlog, async (route) => {
		await held;
		await route.continue();
	});
	const undo = page.getByRole('button', { name: 'Undo one Drink water' });
	await undo.click();
	await expect(biking).toContainText('1/8 today');
	const answered = page.waitForResponse((response) => isUnlog(new URL(response.url())));
	release();
	await answered;
	await page.unroute(isUnlog);
	await expect(biking).toContainText('1/8 today');
});

test('undoing to zero keeps keyboard focus in the row', async ({ page }) => {
	await onToday(page);
	await page.getByRole('button', { name: 'Log Drink water' }).click();
	await expect(page.getByText('1/8 today')).toBeVisible();
	await page.getByRole('button', { name: 'Undo one Drink water' }).focus();
	await page.keyboard.press('Enter');
	await expect(page.getByText('0/8 today')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Log Drink water' })).toBeFocused();
});

test('logging and undoing keep the scroll position', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 500 });
	await onToday(page);
	await openSection(page, 'Log a slip');
	const slip = page.getByRole('button', { name: 'Log Eat out' });
	await slip.scrollIntoViewIfNeeded();
	const before = await page.evaluate(() => window.scrollY);
	expect(before).toBeGreaterThan(100);
	// Measure before the next click: Playwright scrolls a target into view before clicking it.
	const logged = page.waitForResponse((r) => r.url().includes('/today/__data.json'));
	await slip.click();
	await logged;
	await expect(section(page, 'Log a slip')).toContainText('1 of');
	expect(Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThan(40);
	const undone = page.waitForResponse((r) => r.url().includes('/today/__data.json'));
	await page.getByRole('button', { name: 'Undo one Eat out' }).click();
	await undone;
	await expect(section(page, 'Log a slip')).toContainText('0 of');
	expect(Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThan(40);
});

test('the card header reflects check-ins', async ({ page }) => {
	await onToday(page);
	const pointsOf = async () => {
		await page.goto('/card');
		const text = await page.getByText(/^\d+% complete$/).innerText();
		return Number(text.split('%')[0]);
	};
	const before = await pointsOf();
	await page.goto('/today');
	await waitForHydration(page);
	await openSection(page, 'More you can do');
	await page.getByRole('button', { name: 'Log Finish a book' }).click();
	await expect(page.getByText('Done (1)')).toBeVisible();
	await openSection(page, 'Done');
	await expect(section(page, 'Done').filter({ hasText: 'Finish a book' })).toContainText(
		'1 of 1 this month'
	);
	expect(await pointsOf()).toBeGreaterThan(before);
});

test('keyboard focus stays on + after a log that leaves the row open', async ({ page }) => {
	await onToday(page);
	const log = page.getByRole('button', { name: 'Log Drink water' });
	await log.focus();
	const logged = page.waitForResponse((r) => r.url().includes('/today/__data.json'));
	await page.keyboard.press('Enter');
	await logged;
	await expect(log).toBeFocused();
});

test('focus goes to the next row when a logged row moves away', async ({ page }) => {
	await onToday(page);
	await openSection(page, 'More you can do');
	const links = section(page, 'More you can do').getByRole('link');
	const names = await links.allInnerTexts();
	// The board is shuffled, so the row can be last: then the one before it takes focus.
	const at = names.indexOf('Call an old friend');
	const neighbour = names[at + 1] ?? names[at - 1];
	await page.getByRole('button', { name: 'Log Call an old friend' }).focus();
	await page.keyboard.press('Enter');
	await expect(page.getByText('Done (1)')).toBeVisible();
	await expect(page.getByRole('button', { name: `Log ${neighbour}` })).toBeFocused();
});

test('focus goes to the done message when nothing is left', async ({ page }) => {
	await onToday(page);
	for (let i = 1; i <= 8; i++) {
		await page.getByRole('button', { name: 'Log Drink water' }).click();
		if (i < 8) await expect(page.getByText(`${i}/8 today`)).toBeVisible();
	}
	await expect(section(page, 'Do today')).toHaveCount(1);
	await page.getByRole('button', { name: 'Log Scoop the litter box' }).focus();
	await page.keyboard.press('Enter');
	await expect(page.locator('[data-today-top]')).toHaveText("You're done for today");
	await expect(page.locator('[data-today-top]')).toBeFocused();
});

test('a move is announced', async ({ page }) => {
	await onToday(page);
	await page.getByRole('button', { name: 'Log Scoop the litter box' }).click();
	await expect(page.locator('[data-moves]')).toHaveText('Scoop the litter box moved to Done');
	// Another day's list is not a move.
	await page.getByRole('link', { name: 'Yesterday', exact: true }).click();
	await expect(section(page, 'Not finished')).toHaveCount(7);
	await expect(page.locator('[data-moves]')).toHaveText('');
});

test('a tap far down the page does not jump it', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 500 });
	await onToday(page);
	await openSection(page, 'More you can do');
	const log = page.getByRole('button', { name: 'Log Call an old friend' });
	await log.evaluate((el) => el.scrollIntoView({ block: 'center' }));
	const before = await page.evaluate(() => window.scrollY);
	expect(before).toBeGreaterThan(100);
	await log.click();
	await expect(page.getByText('Done (1)')).toBeVisible();
	expect(Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThan(100);
});

test('heads up leaves out what the list already says', async ({ page }) => {
	await onToday(page, OCT_18, '2026-10-23T12:00:00Z');
	await expect(section(page, 'Do today').filter({ hasText: 'Meditate' })).toBeVisible();
	await expect(
		page.getByRole('region', { name: 'Heads up' }).filter({ hasText: 'Meditate' })
	).toHaveCount(0);
});

test('focus goes to + when an undo reaches zero', async ({ page }) => {
	await onToday(page);
	await page.getByRole('button', { name: 'Log Drink water' }).click();
	await expect(page.getByText('1/8 today')).toBeVisible();
	await page.getByRole('button', { name: 'Undo one Drink water' }).focus();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('button', { name: 'Log Drink water' })).toBeFocused();
});

/** Holds the next request to `path` at the server's door until the returned function is called. */
async function hold(page: Page, path: RegExp): Promise<() => void> {
	let release = () => {};
	const released = new Promise<void>((resolve) => (release = resolve));
	await page.route(
		path,
		async (route) => {
			await released;
			await route.continue();
		},
		{ times: 1 }
	);
	return release;
}

test('a save that finishes late leaves an open pop-up alone', async ({ page }) => {
	await onToday(page);
	const release = await hold(page, /\/today\?\/log/);
	await page.getByRole('button', { name: 'Log Drink water' }).click();
	await page.getByRole('link', { name: 'Drink water', exact: true }).click();
	const popUp = page.getByRole('dialog', { name: 'Drink water' });
	await expect(popUp).toBeVisible();
	const refreshed = page.waitForResponse((r) => r.url().includes('/today/__data.json'));
	release();
	await (await refreshed).finished();
	await page.waitForTimeout(300); // long enough for the refresh to land
	await expect(popUp).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(section(page, 'Do today').filter({ hasText: 'Drink water' })).toContainText(
		'1/8 today'
	);
});

test('a pop-up closed before its save finishes still updates Today', async ({ page }) => {
	await onToday(page);
	await page.getByRole('link', { name: 'Drink water', exact: true }).click();
	const popUp = page.getByRole('dialog', { name: 'Drink water' });
	const release = await hold(page, /\/card\/squares\/[^/]+\?\/log/);
	await popUp.getByRole('button', { name: 'Add one' }).click();
	const refreshed = page.waitForResponse((r) => r.url().includes('/today/__data.json'));
	await page.keyboard.press('Escape');
	await expect(popUp).toBeHidden();
	await refreshed;
	release();
	await expect(section(page, 'Do today').filter({ hasText: 'Drink water' })).toContainText(
		'1/8 today'
	);
});

test('a save that finishes late does not take the focus back', async ({ page }) => {
	await onToday(page);
	const release = await hold(page, /\/today\?\/log/);
	await page.getByRole('button', { name: 'Log Scoop the litter box' }).focus();
	await page.keyboard.press('Enter');
	const elsewhere = page.locator('summary').filter({ hasText: 'Log a slip' });
	await elsewhere.focus();
	release();
	await expect(page.getByText('Done (1)')).toBeVisible();
	await page.waitForTimeout(300); // long enough for a late focus change
	await expect(elsewhere).toBeFocused();
});

test('a save that finishes late keeps the day picked since', async ({ page }) => {
	await onToday(page);
	await page.getByRole('link', { name: 'Drink water', exact: true }).click();
	const popUp = page.getByRole('dialog', { name: 'Drink water' });
	const release = await hold(page, /\/card\/squares\/[^/]+\?\/log/);
	await popUp.getByRole('button', { name: 'Add one' }).click();
	await popUp.getByLabel('Monday October 19, not logged').click();
	await expect(popUp.getByRole('heading', { name: /^Monday, Oct 19/ })).toBeVisible();
	release();
	await expect(popUp.getByLabel('Tuesday October 20, 1 logged')).toBeVisible();
	await expect(popUp.getByRole('heading', { name: 'Monday, Oct 19: 0 logged' })).toBeVisible();
});
