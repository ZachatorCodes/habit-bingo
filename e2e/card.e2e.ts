import { expect, test, type Page } from '@playwright/test';
import {
	boardButtons,
	boardNames,
	buildAndStartCard,
	buildToBoard,
	expectNoHorizontalScroll,
	fillRewards,
	newMember,
	newMemberWithHabits,
	newMemberWithoutJs,
	setClock,
	waitForHydration
} from './fixtures.ts';

/** The squares' accessible names, in board order. */
async function squareNames(page: Page): Promise<string[]> {
	return page
		.locator('main [role="img"][data-state]')
		.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? ''));
}

test('card sizes carry no points multiplier', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await page.goto('/card/build');
	await expect(page.getByText('8 habits', { exact: true })).toBeVisible();
	await expect(page.getByText('24 habits', { exact: true })).toBeVisible();
	await expect(page.getByText(/× points/)).toHaveCount(0);
});

test('a new card starts at 0% complete, with no bingo and no points anywhere', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await setClock(page, '2026-11-10T12:00:00Z');
	await buildToBoard(page);
	await fillRewards(page);
	await page.getByRole('button', { name: 'Start card' }).click();
	await expect(page).toHaveURL(/\/card\?started=1$/);
	await expect(page.getByText('0% complete')).toBeVisible();
	await expect(page.getByText(/\bpts\b|\bpoints?\b/)).toHaveCount(0);
	await page.goto('/today');
	await expect(page.getByText(/\bpts\b|\bpoints?\b/)).toHaveCount(0);
	await expect(page.getByText('Bingo!')).toHaveCount(0);
	await expect(page.getByRole('list', { name: 'Rewards' }).getByText('Reached')).toHaveCount(0);
});

test('a new member builds and starts a 3×3 card', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await buildToBoard(page);
	await fillRewards(page);
	await expect(
		page.getByText('You can change everything for 48 hours after you start.')
	).toBeVisible();
	expect(await squareNames(page)).toHaveLength(9);

	await page.getByRole('button', { name: 'Start card' }).click();
	await expect(page).toHaveURL(/\/card\?started=1$/);
	await expect(page.getByRole('heading', { name: /\w+ Bingo$/ })).toBeVisible();
	await expect(page.getByText('Card started!')).toBeVisible();
	expect(await squareNames(page)).toHaveLength(9);
	const rewards = page.getByRole('list', { name: 'Rewards' });
	await expect(rewards.getByText('Ice cream')).toBeVisible();
	await expect(rewards.getByText('5 squares')).toBeVisible();
	await expect(rewards.getByText('Movie night')).toBeVisible();
	await expect(rewards.getByText('A weekend away')).toBeVisible();
	await expect(page.getByText(/Edits close/)).toBeVisible();

	// The draft is gone: building again goes to the card.
	await page.goto('/card/build');
	await expect(page).toHaveURL(/\/card$/);
});

test('shuffle changes the board but keeps the habits', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await buildToBoard(page);
	const before = await squareNames(page);
	// A shuffle can land on the same order by chance (1 in 362,880), so try a few times.
	let after = before;
	for (let tries = 0; tries < 3 && after.join() === before.join(); tries++) {
		const saved = page.waitForResponse(
			(r) => r.url().includes('/card/build/board') && r.request().method() === 'POST'
		);
		await page.getByRole('button', { name: 'Shuffle' }).click();
		await saved;
		await expect
			.poll(async () => (await squareNames(page)).join(), { timeout: 3000 })
			.not.toBe(after.join())
			.catch(() => {});
		after = await squareNames(page);
	}
	expect(after.join()).not.toBe(before.join());
	expect([...after].sort()).toEqual([...before].sort());
	await expect(page).toHaveURL(/\/card\/build\/board$/);
});

test('Today and the nav lead to the card', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await page.goto('/today');
	// The header says "No card yet" below 1024px; the prompt shows at every width.
	await expect(
		page.getByText("Build this month's card to start checking in.").filter({ visible: true })
	).toBeVisible();
	await page.getByRole('link', { name: 'Build one' }).click();
	await expect(page).toHaveURL(/\/card\/build\/size$/);

	const nav = page.getByRole('navigation', { name: 'Main' });
	await nav.getByRole('link', { name: 'Card' }).click();
	await expect(page).toHaveURL(/\/card$/);
	await expect(page.getByText(/No card for \w+ yet\./)).toBeVisible();
	await expect(nav.getByRole('link', { name: 'Card' })).toHaveAttribute('aria-current', 'page');

	await buildToBoard(page);
	await fillRewards(page);
	await expect(nav.getByRole('link', { name: 'Card' })).toHaveAttribute('aria-current', 'page');
	await page.getByRole('button', { name: 'Start card' }).click();
	await expect(page).toHaveURL(/\/card\?started=1$/);

	await page.goto('/today');
	await nav.getByRole('link', { name: 'Card' }).click();
	await expect(page).toHaveURL(/\/card$/);
});

test('a draft in progress offers to continue building', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await buildToBoard(page);
	await page.goto('/card');
	await page.getByRole('link', { name: 'Continue building' }).click();
	await expect(page).toHaveURL(/\/card\/build\/board$/);
});

test('starting twice makes one card', async ({ page, baseURL }) => {
	await newMemberWithHabits(page, 8);
	await buildToBoard(page);
	const post = () =>
		page.request.post('/card/build/board?/start', {
			headers: { origin: baseURL!, accept: 'text/html' },
			form: { bingo: 'Ice cream', sixty: 'Movie night', blackout: 'A weekend away' }
		});
	const responses = await Promise.all([post(), post()]);
	for (const response of responses) expect(response.url()).toMatch(/\/card(\?started=1)?$/);
	expect(responses.filter((r) => r.url().endsWith('started=1'))).toHaveLength(1);

	await page.goto('/card');
	expect(await squareNames(page)).toHaveLength(9);
});

test('a habit archived before starting leaves an empty square', async ({ page, baseURL }) => {
	await newMemberWithHabits(page, 9);
	await buildToBoard(page);
	const before = await boardNames(page);

	await page.goto('/me/habits');
	await waitForHydration(page);
	await page.getByRole('button', { name: `Archive ${before[0]}`, exact: true }).click();
	await expect(page.getByRole('button', { name: `Archive ${before[0]}`, exact: true })).toHaveCount(
		0
	);

	const response = await page.request.post('/card/build/board?/start', {
		headers: { origin: baseURL!, accept: 'text/html' },
		form: { bingo: 'Ice cream', sixty: 'Movie night', blackout: 'A weekend away' }
	});
	expect(response.status()).toBe(400);
	expect(await response.text()).toContain('Pick a habit for 1 square.');

	// The rewards typed before that refusal are saved.
	await page.goto('/card/build/board');
	await waitForHydration(page);
	await expect(page.getByRole('definition').first()).toHaveText('Ice cream');
	await page.getByText('Edit rewards').click();
	expect(await boardNames(page)).toEqual(['Pick a habit', ...before.slice(1)]);
	await fillRewards(page);
	await page.getByRole('button', { name: 'Start card' }).click();
	await expect(page.getByRole('alert')).toHaveText(/Pick a habit for 1 square\./);
	await expect(boardButtons(page).first()).toBeFocused();
	await page.getByRole('button', { name: 'Surprise me' }).click();
	await expect(page.getByRole('button', { name: 'Pick a habit' })).toHaveCount(0);
	expect((await boardNames(page)).slice(1)).toEqual(before.slice(1));
	await page.getByRole('button', { name: 'Start card' }).click();
	await expect(page).toHaveURL(/\/card\?started=1$/);
});

test('the whole builder works without JavaScript', async ({ browser }) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	await newMemberWithoutJs(page);
	await page.goto('/me/habits?welcome=1');
	for (let i = 1; i <= 8; i++) {
		await page.getByRole('button', { name: /^Add / }).first().click();
		await expect(page.getByRole('button', { name: / added$/ })).toHaveCount(i);
	}

	await page.goto('/card/build');
	await page
		.locator('label')
		.filter({ has: page.getByRole('radio', { name: /3×3/ }) })
		.click();
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/card\/build\/habits$/);
	const labels = page.locator('label').filter({ has: page.getByRole('checkbox') });
	for (let i = 0; i < 8; i++) await labels.nth(i).click();
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/card\/build\/board$/);

	// Choose, swap, adjust and change, all as plain forms.
	const names = await boardNames(page);
	await boardButtons(page).first().click();
	await expect(boardButtons(page).first()).toHaveAttribute('aria-pressed', 'true');
	await boardButtons(page).last().click();
	const swapped = [names[7], ...names.slice(1, 7), names[0]];
	expect(await boardNames(page)).toEqual(swapped);
	await boardButtons(page).first().click();
	await page.getByText('Adjust target').click();
	await page.getByRole('spinbutton', { name: 'Target' }).fill('2');
	await page.getByRole('button', { name: 'Set target' }).click();
	await page.getByText('Adjust target').click();
	await expect(page.getByRole('spinbutton', { name: 'Target' })).toHaveValue('2');
	await page.getByText('Change habit').click();
	// Every library habit is on the card, so this one comes from Quick start.
	await page.getByRole('button', { name: 'Surprise me (adds a Quick start habit)' }).click();
	const changed = await boardNames(page);
	expect(changed.slice(1)).toEqual(swapped.slice(1));
	expect(names).not.toContain(changed[0]);

	await page.getByRole('button', { name: 'Shuffle' }).click();
	await expect(page).toHaveURL(/\/card\/build\/board/);
	await fillRewards(page);
	await page.getByRole('button', { name: 'Start card' }).click();
	await expect(page).toHaveURL(/\/card\?started=1$/);
	await expect(page.getByText('Card started!')).toBeVisible();
	expect(await squareNames(page)).toHaveLength(9);
	await context.close();
});

test('the welcome panel links to the builder', async ({ page }) => {
	await newMemberWithHabits(page, 1);
	await page.goto('/me/habits?welcome=1');
	await page.getByRole('link', { name: /Build your first card/ }).click();
	await expect(page).toHaveURL(/\/card\/build\/size$/);
});

test('within 48 hours the card can be edited', async ({ page }) => {
	await newMemberWithHabits(page, 9);
	await buildAndStartCard(page);
	await waitForHydration(page);
	const before = await squareNames(page);

	await page.getByRole('button', { name: 'Edit card' }).click();
	await expect(page).toHaveURL(/\/card\/build\/board$/);
	await waitForHydration(page);
	const names = await boardNames(page);
	expect(before.map((name) => name.split(':')[0]).filter((_, i) => i !== 4)).toEqual(names);
	await expect(page.getByRole('button', { name: 'Start card' })).toHaveCount(0);
	await boardButtons(page).nth(1).click();
	await page.getByText('Change habit').click();
	await page.getByRole('button', { name: 'Surprise me' }).click();
	await expect.poll(async () => (await boardNames(page))[1]).not.toBe(names[1]);
	const changed = await boardNames(page);
	await page.getByText('Edit rewards').click();
	await expect(page.getByLabel('First bingo')).toHaveValue('Ice cream');
	await page.getByLabel('First bingo').fill('Pizza night');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page).toHaveURL(/\/card\?saved=1$/);
	await expect(page.getByText('Changes saved.')).toBeVisible();
	await expect(page.getByRole('list', { name: 'Rewards' }).getByText('Pizza night')).toBeVisible();
	const after = (await squareNames(page)).map((name) => name.split(':')[0]);
	expect(after.filter((_, i) => i !== 4)).toEqual(changed);
	await expect(page.getByRole('button', { name: 'Edit card' })).toBeVisible();
});

test('editing shows the card targets and keeps them', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await buildToBoard(page);
	await boardButtons(page).first().click();
	await page.getByText('Adjust target').click();
	const target = page.getByRole('spinbutton', { name: 'Target' });
	const changed = String(Number(await target.inputValue()) === 1 ? 2 : 1);
	await target.fill(changed);
	await page.getByRole('button', { name: 'Set target' }).click();
	await expect(page.getByRole('button', { name: /^Back to/ })).toBeVisible();
	await fillRewards(page);
	await page.getByRole('button', { name: 'Start card' }).click();
	await expect(page).toHaveURL(/\/card\?started=1$/);
	await waitForHydration(page);

	// Saving without touching the target keeps it, and the next edit still shows it.
	for (let time = 0; time < 2; time++) {
		await page.getByRole('button', { name: 'Edit card' }).click();
		await expect(page).toHaveURL(/\/card\/build\/board$/);
		await waitForHydration(page);
		await boardButtons(page).first().click();
		await page.getByText('Adjust target').click();
		await expect(target).toHaveValue(changed);
		await page.getByRole('button', { name: 'Save changes' }).click();
		await expect(page).toHaveURL(/\/card\?saved=1$/);
		await waitForHydration(page);
	}
});

test('replacing a logged habit warns first, and putting it back keeps its check-ins', async ({
	page
}) => {
	await newMemberWithHabits(page, 9);
	await buildAndStartCard(page);
	const name = 'Drink water';
	const square = page.getByRole('link', { name: /^Drink water: / });
	const href = (await square.getAttribute('href'))!;
	await page.goto(href);
	await waitForHydration(page);
	await page.getByRole('button', { name: 'Add one' }).click();
	await expect(page.getByLabel(/, 1 logged/)).toBeVisible();

	await page.goto('/card');
	await waitForHydration(page);
	await page.getByRole('button', { name: 'Edit card' }).click();
	await expect(page).toHaveURL(/\/card\/build\/board$/);
	await waitForHydration(page);
	await expect(page.getByText(/Saving deletes/)).toHaveCount(0);
	const position = (await boardNames(page)).indexOf(name);
	await boardButtons(page).nth(position).click();
	await page.getByText('Change habit').click();
	await expect(page.getByText('1 check-in will be deleted when you save.')).toBeVisible();
	await page.getByRole('button', { name: 'Surprise me' }).click();
	await expect(page.getByText('Saving deletes 1 check-in.')).toBeVisible();

	await boardButtons(page).nth(position).click();
	await page.getByText('Change habit').click();
	await page.getByRole('button', { name: new RegExp(`^${name}`) }).click();
	await expect(page.getByText(/Saving deletes/)).toHaveCount(0);
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page).toHaveURL(/\/card\?saved=1$/);
	await page.goto(href);
	await expect(page.getByLabel(/, 1 logged/)).toBeVisible();
});

test('cancel editing leaves the card unchanged', async ({ page }) => {
	await newMemberWithHabits(page, 9);
	await buildAndStartCard(page);
	await waitForHydration(page);
	const before = await squareNames(page);

	await page.getByRole('button', { name: 'Edit card' }).click();
	await expect(page).toHaveURL(/\/card\/build\/board$/);
	await waitForHydration(page);
	await boardButtons(page).first().click();
	await boardButtons(page).last().click();
	await page.getByText('Edit rewards').click();
	await page.getByLabel('First bingo').fill('Changed my mind');
	await page.getByRole('button', { name: 'Save rewards' }).click();
	await expect(page.getByRole('definition').first()).toHaveText('Changed my mind');
	await page.getByRole('button', { name: 'Cancel editing' }).click();
	await expect(page).toHaveURL(/\/card$/);
	await expect(page.getByRole('list', { name: 'Rewards' }).getByText('Ice cream')).toBeVisible();
	await expect(page.getByText('Changed my mind')).toHaveCount(0);
	expect(await squareNames(page)).toEqual(before);

	// The draft is gone: the builder goes straight back to the card.
	await page.goto('/card/build/board');
	await expect(page).toHaveURL(/\/card$/);
});

test('pressing Edit card again keeps the changes made so far', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await buildAndStartCard(page);
	await waitForHydration(page);
	await page.getByRole('button', { name: 'Edit card' }).click();
	await expect(page).toHaveURL(/\/card\/build\/board$/);
	await waitForHydration(page);
	await boardButtons(page).first().click();
	await boardButtons(page).last().click();
	await expect(page.getByRole('status')).toHaveText(/swapped places/);
	const names = await boardNames(page);
	await page.goto('/card');
	await waitForHydration(page);
	await page.getByRole('button', { name: 'Edit card' }).click();
	await expect(page).toHaveURL(/\/card\/build\/board$/);
	expect(await boardNames(page)).toEqual(names);
});

test('surprise me never brings back a habit archived since', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await buildAndStartCard(page);
	await page.goto('/me/habits');
	await waitForHydration(page);
	await page.getByRole('button', { name: 'Archive Go biking', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Archive Go biking', exact: true })).toHaveCount(0);
	await page.goto('/card');
	await waitForHydration(page);
	await page.getByRole('button', { name: 'Edit card' }).click();
	await expect(page).toHaveURL(/\/card\/build\/board$/);
	await waitForHydration(page);
	await page.getByRole('button', { name: 'Go biking', exact: true }).click();
	for (let i = 0; i < 2; i++) {
		if (i > 0) await boardButtons(page).first().click();
		await page.getByText('Change habit').click();
		await page.getByRole('button', { name: 'Surprise me (adds a Quick start habit)' }).click();
		await expect(page.getByText('Change habit')).toHaveCount(0);
		expect(await boardNames(page)).not.toContain('Go biking');
	}
	// It can still be put back by hand.
	await boardButtons(page).first().click();
	await page.getByText('Change habit').click();
	await expect(page.getByRole('button', { name: /^Go biking/ }).first()).toBeVisible();
});

test('editing has only the board', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await buildAndStartCard(page);
	await waitForHydration(page);
	await page.getByRole('button', { name: 'Edit card' }).click();
	await expect(page).toHaveURL(/\/card\/build\/board$/);
	await expect(page.getByRole('list', { name: 'Card builder steps' })).toHaveCount(0);
	for (const step of ['size', 'habits', 'targets', 'rewards']) {
		await page.goto(`/card/build/${step}`);
		await expect(page).toHaveURL(/\/card\/build\/board$/);
	}
});

test('the test clock moves the app to another month', async ({ page }) => {
	await newMember(page);
	await setClock(page, '2026-11-02T12:00:00Z');
	await page.goto('/card');
	await expect(page.getByText('No card for November yet.')).toBeVisible();
	await setClock(page, '2026-12-02T12:00:00Z');
	await page.goto('/card');
	await expect(page.getByText('No card for December yet.')).toBeVisible();
});

test('5×5 names show on a phone', async ({ page, baseURL }) => {
	test.setTimeout(90_000); // 24 habits plus the whole builder
	await newMember(page);
	await setClock(page, '2026-10-15T12:00:00Z'); // the center is Free before the last week
	// 24 habits with 40-character names, created straight through the form action.
	for (let i = 0; i < 24; i++) {
		// Habit 00 is 40 characters with no spaces, the worst case for wrapping.
		const name =
			i === 0
				? 'Unbroken'.padEnd(40, 'x')
				: `Habit ${String(i).padStart(2, '0')} with a rather long name ok`.slice(0, 40);
		const response = await page.request.post('/me/habits/new', {
			headers: { origin: baseURL!, accept: 'text/html' },
			form: {
				icon: 'flower-lotus',
				name,
				category: 'mind',
				direction: 'atLeast',
				period: 'week',
				countMode: 'days',
				target: '2'
			},
			maxRedirects: 0
		});
		expect(response.status()).toBe(303);
	}
	await page.setViewportSize({ width: 390, height: 844 });
	await buildToBoard(page, '', 5);
	// The board being built fits the smallest phone, with squares big enough to tap.
	await page.setViewportSize({ width: 360, height: 740 });
	await expectNoHorizontalScroll(page);
	const tapTarget = (await boardButtons(page).first().boundingBox())!;
	expect(Math.min(tapTarget.width, tapTarget.height)).toBeGreaterThanOrEqual(44);
	await boardButtons(page).filter({ hasText: 'Unbroken' }).click();
	await expect(page.getByRole('heading', { name: /Unbroken/ })).toBeVisible();
	await expectNoHorizontalScroll(page);
	// A long unspaced name must not widen the picker either (it used to block taps).
	await page.goto('/card/build/habits');
	await expectNoHorizontalScroll(page);
	await page.goto('/card/build/board');
	await waitForHydration(page);
	await fillRewards(page);
	await page.getByRole('button', { name: 'Start card' }).click();
	await expect(page).toHaveURL(/\/card\?started=1$/);

	await page.setViewportSize({ width: 360, height: 740 });
	// Review Focus 5: every name shows, long ones stop at two lines, no sideways scrolling.
	const names = page.locator('main [data-label]');
	await expect(names).toHaveCount(24);
	for (const name of await names.all()) await expect(name).toBeVisible();
	const long = names.filter({ hasText: 'Unbrokenxxx' });
	const { height, lineHeight } = await long.evaluate((el) => ({
		// line-clamp clips the box; scrollHeight would still count the hidden lines.
		height: el.clientHeight,
		lineHeight: parseFloat(getComputedStyle(el).lineHeight)
	}));
	expect(height).toBeLessThanOrEqual(Math.ceil(lineHeight * 2));
	// Ordinary words wrap at spaces; only an unspaced run may break anywhere.
	const spaced = await names.filter({ hasText: 'Habit 01' }).evaluate((el) => ({
		wrap: getComputedStyle(el).overflowWrap,
		brk: getComputedStyle(el).wordBreak
	}));
	expect(spaced).toEqual({ wrap: 'anywhere', brk: 'normal' });
	await expectNoHorizontalScroll(page);

	// The habit panel: the long name wraps and Close stays on screen; then the habit's own page.
	const square = page.getByRole('link', { name: /Unbroken/ });
	const href = (await square.getAttribute('href'))!;
	await waitForHydration(page);
	await square.click();
	const close = (await page
		.getByRole('dialog')
		.getByRole('button', { name: 'Close' })
		.boundingBox())!;
	expect(close.x + close.width).toBeLessThanOrEqual(360);
	await page.goto(href);
	await expect(page.getByRole('heading', { name: /Unbroken/ })).toBeVisible();
	await expectNoHorizontalScroll(page);

	// The same long name on Today's rows.
	await page.goto('/today');
	await expectNoHorizontalScroll(page);
});

test('a 3×3 card keeps 168px squares with 46px icons on wide screens', async ({ page }, info) => {
	test.skip(info.project.name === 'phone');
	await newMemberWithHabits(page, 8);
	await buildAndStartCard(page);
	const square = page.locator('main [role="img"][data-state]').first();
	const { width } = (await square.boundingBox())!;
	expect(width).toBeGreaterThanOrEqual(160);
	expect(width).toBeLessThanOrEqual(172);
	expect((await square.locator('svg').first().boundingBox())!.width).toBe(46);
});

test('the free square is solid ink', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await setClock(page, '2026-10-15T12:00:00Z'); // the center is Free before the last week
	await buildToBoard(page);
	await fillRewards(page);
	const free = page.locator('main [role="img"][data-state="free"]');
	await expect(free).toHaveCount(1);
	await expect(free).toHaveCSS('background-color', 'rgb(31, 43, 35)');
	await page.getByRole('button', { name: 'Start card' }).click();
	await expect(page).toHaveURL(/\/card\?started=1$/);
	await expect(page.locator('main [role="img"][data-state="free"]')).toHaveCSS(
		'background-color',
		'rgb(31, 43, 35)'
	);
});
