import { expect, test, type Page } from '@playwright/test';
import {
	boardButtons,
	boardNames,
	buildToBoard,
	fillRewards,
	newMember,
	newMemberWithHabits,
	newMemberWithoutJs,
	waitForHydration
} from './fixtures.ts';

/** Picks a size by clicking its visible label (the radio itself is visually hidden). */
async function chooseSize(page: Page, name: RegExp): Promise<void> {
	await page
		.locator('label')
		.filter({ has: page.getByRole('radio', { name }) })
		.click();
	await expect(page.getByRole('radio', { name })).toBeChecked();
}

/** Ticks the first `count` unticked habits by clicking their visible labels. */
async function pickHabits(page: Page, count: number): Promise<void> {
	const labels = page.locator('label').filter({ has: page.getByRole('checkbox') });
	for (let i = 0; i < count; i++) await labels.nth(i).click();
}

async function startAtHabits(page: Page): Promise<void> {
	await page.goto('/card/build');
	await expect(page).toHaveURL(/\/card\/build\/size$/);
	await waitForHydration(page);
	await chooseSize(page, /3×3/);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/card\/build\/habits$/);
	await waitForHydration(page);
}

test('the builder starts at Size and moves to Habits', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await page.goto('/card/build');
	await expect(page).toHaveURL(/\/card\/build\/size$/);
	await expect(page.getByRole('list', { name: 'Card builder steps' })).toBeVisible();
	await expect(page.getByText('You have 8 habits / need 8')).toBeVisible();
	await expect(page.getByText('Add 16 more in the next step.')).toBeVisible();
	await waitForHydration(page);

	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page.getByRole('alert')).toHaveText(/Pick a size\./);
	await expect(page.getByRole('radiogroup', { name: 'Card size' })).toHaveAccessibleDescription(
		/Pick a size\./
	);

	const checkIcons = page
		.locator('label')
		.filter({ has: page.getByRole('radio') })
		.locator('svg');
	await expect(checkIcons.first()).toBeHidden();
	await chooseSize(page, /3×3/);
	// The chosen size shows a check, not only a colour.
	await expect(checkIcons.filter({ visible: true })).toHaveCount(1);
	await expect(page.locator('label').filter({ hasText: '3×3' }).locator('svg')).toBeVisible();
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/card\/build\/habits$/);
	await expect(page.getByRole('heading', { name: 'Pick your habits' })).toBeVisible();
	await expect(page.getByText('0 of 8 picked')).toBeVisible();
	await waitForHydration(page);

	await pickHabits(page, 8);
	await expect(page.getByText('8 of 8 picked')).toBeVisible();
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/card\/build\/board$/);
	await expect(page.getByRole('link', { name: 'Habits' })).toBeVisible();

	// Progress is saved: coming back later resumes at the first open step.
	await page.goto('/card/build');
	await expect(page).toHaveURL(/\/card\/build\/board$/);
	await page.goto('/card/build/habits');
	await expect(page.getByText('8 of 8 picked')).toBeVisible();
});

test('picking the wrong number of habits explains the count', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await startAtHabits(page);
	await pickHabits(page, 7);
	await expect(page.getByText('7 of 8 picked')).toBeVisible();
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page.getByRole('alert')).toHaveText(/Pick exactly 8 habits\./);
	await expect(page.getByRole('group', { name: 'Your habits' })).toHaveAccessibleDescription(
		/Pick exactly 8 habits\./
	);
	await expect(page).toHaveURL(/\/card\/build\/habits$/);
	await expect(page.getByText('7 of 8 picked')).toBeVisible();
});

test('a habit created inline is picked', async ({ page }) => {
	await newMemberWithHabits(page, 3);
	await startAtHabits(page);
	await page.getByText('New habit', { exact: true }).click();
	await page
		.locator('label')
		.filter({ has: page.getByRole('radio', { name: 'Target', exact: true }) })
		.click();
	await page.getByRole('textbox', { name: 'Name' }).fill('Stretch daily');
	await page.getByRole('button', { name: 'Add habit' }).click();
	await expect(page.getByRole('checkbox', { name: /Stretch daily/ })).toBeChecked();
	await expect(page.getByText('1 of 8 picked')).toBeVisible();
	await expect(page).toHaveURL(/\/card\/build\/habits$/);
});

test("another person's habit id is refused", async ({ browser, page }) => {
	await newMemberWithHabits(page, 8);
	const other = await browser.newContext();
	const otherPage = await other.newPage();
	await newMemberWithHabits(otherPage, 8);
	await startAtHabits(otherPage);
	const foreign = await otherPage
		.getByRole('checkbox')
		.evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value));
	expect(foreign).toHaveLength(8);

	await startAtHabits(page);
	const response = await page.request.post('/card/build/habits?/habits', {
		// A repeated field, as the form sends it.
		data: new URLSearchParams(foreign.map((id) => ['habitIds', id])).toString(),
		headers: {
			'content-type': 'application/x-www-form-urlencoded',
			origin: new URL(page.url()).origin
		}
	});
	expect(response.status()).toBe(400);
	expect(await response.text()).toContain('Pick from your habits.');
	await other.close();
});

test('swapping two squares moves only those two, and survives a reload', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await buildToBoard(page);
	const names = await boardNames(page);
	const squares = boardButtons(page);
	await squares.first().click();
	await expect(squares.first()).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByRole('heading', { name: names[0] })).toBeVisible();
	await squares.last().click();
	const swapped = [names[7], ...names.slice(1, 7), names[0]];
	await expect.poll(() => boardNames(page)).toEqual(swapped);
	await expect(page.getByRole('status')).toHaveText(`${names[0]} and ${names[7]} swapped places.`);
	await expect(squares.last()).toBeFocused();
	await expect(page.locator('[aria-pressed="true"]')).toHaveCount(0);
	await page.reload();
	expect(await boardNames(page)).toEqual(swapped);
});

test('tapping the chosen square again lets go', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await buildToBoard(page);
	const first = boardButtons(page).first();
	await first.click();
	await expect(page.getByText('Change habit')).toBeVisible();
	await first.click();
	await expect(first).toHaveAttribute('aria-pressed', 'false');
	await expect(page.getByText('Change habit')).toHaveCount(0);
});

test('quick swaps all count, in order', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await buildToBoard(page);
	const [a, b, c, ...rest] = await boardNames(page);
	// The second swap moves a square the first is still saving.
	for (const i of [0, 1, 1, 2]) await boardButtons(page).nth(i).click({ noWaitAfter: true });
	await expect(page.getByRole('status')).toHaveText(`${a} and ${c} swapped places.`);
	await page.reload();
	expect(await boardNames(page)).toEqual([b, c, a, ...rest]);
});

test('a stale tab cannot change the wrong square', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await buildToBoard(page);
	const names = await boardNames(page);
	const stale = await page.context().newPage();
	await stale.goto('/card/build/board');
	await waitForHydration(stale);

	await boardButtons(page).first().click();
	await boardButtons(page).nth(1).click();
	await expect(page.getByRole('status')).toHaveText(/swapped places/);

	await boardButtons(stale).first().click();
	await stale.getByText('Change habit').click();
	await stale.getByRole('button', { name: /^Surprise me/ }).click();
	await expect(stale.getByRole('alert')).toHaveText(/Your board changed\. Try again\./);
	const now = [names[1], names[0], ...names.slice(2)];
	await expect.poll(() => boardNames(stale)).toEqual(now);
});

test('a target can be adjusted and set back to normal', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await buildToBoard(page);
	await boardButtons(page).first().click();
	await page.getByText('Adjust target').click();
	const target = page.getByRole('spinbutton', { name: 'Target' });
	const normal = await target.inputValue();
	const changed = normal === '1' ? '2' : '1';
	await target.fill(changed);
	await page.getByRole('button', { name: 'Set target' }).click();
	await expect(page.getByRole('status')).toHaveText('Target set.');
	await expect(boardButtons(page).first()).toBeFocused();
	await page.reload();
	await waitForHydration(page);
	await boardButtons(page).first().click();
	await page.getByText('Adjust target').click();
	await expect(target).toHaveValue(changed);
	await page.getByRole('button', { name: `Back to ${normal}` }).click();
	await expect(target).toHaveValue(normal);
	await expect(page.getByRole('button', { name: /^Back to/ })).toHaveCount(0);
});

test('an out-of-range target is explained beside the field', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await buildToBoard(page);
	await boardButtons(page).first().click();
	await page.getByText('Adjust target').click();
	const target = page.getByRole('spinbutton', { name: 'Target' });
	await target.fill('999');
	await page.getByRole('button', { name: 'Set target' }).click();
	await expect(target).toHaveAttribute('aria-invalid', 'true');
	await expect(target).toHaveAccessibleDescription(/Pick a number from \d+ to \d+\./);
	await expect(target).toHaveValue('999');
	await expect(target).toBeFocused();
	// The problem belongs to that square, not the next one chosen.
	await boardButtons(page).first().click();
	await boardButtons(page).nth(1).click();
	await expect(page.getByText(/Pick a number from/)).toHaveCount(0);
});

test('the rewards are asked for before the card starts, and typed ones are kept', async ({
	page
}) => {
	await newMemberWithHabits(page, 8);
	await buildToBoard(page);
	await page.getByLabel('Blackout').fill('A weekend away');
	await page.getByRole('button', { name: 'Start card' }).click();
	await expect(page).toHaveURL(/\/card\/build\/board$/);
	await expect(page.getByText('Write a reward (up to 80 characters).')).toHaveCount(2);
	await expect(page.getByLabel('First bingo')).toBeFocused();
	// Changing the board doesn't lose what was typed.
	await boardButtons(page).first().click();
	await boardButtons(page).last().click();
	await expect(page.getByRole('status')).toHaveText(/swapped places/);
	await expect(page.getByLabel('Blackout')).toHaveValue('A weekend away');

	await fillRewards(page);
	await page.getByRole('button', { name: 'Start card' }).click();
	await expect(page).toHaveURL(/\/card\?started=1$/);
});

test('changing a habit keeps every other square', async ({ page }) => {
	await newMemberWithHabits(page, 9);
	await buildToBoard(page);
	const names = await boardNames(page);
	await boardButtons(page).nth(2).click();
	await page.getByText('Change habit').click();
	const choice = page.locator('button[name="habitId"]');
	await expect(choice).toHaveCount(1);
	const picked = (await choice.locator('.font-extrabold').innerText()).trim();
	await choice.click();
	await expect(page.getByRole('status')).toHaveText(`${picked} is on the board.`);
	expect(await boardNames(page)).toEqual(names.with(2, picked));
	await expect(boardButtons(page).nth(2)).toBeFocused();
	// Let go of, so the next tap chooses another square instead of moving the new habit.
	await expect(boardButtons(page).nth(2)).toHaveAttribute('aria-pressed', 'false');
});

test('a new habit goes straight into the square and the library', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await buildToBoard(page);
	const names = await boardNames(page);
	await boardButtons(page).nth(5).click();
	await page.getByText('Change habit').click();
	await page.getByText('New habit', { exact: true }).click();
	// Refused first: what was typed stays.
	await page.getByRole('textbox', { name: 'Name' }).fill('Stretch daily');
	await page.getByRole('spinbutton', { name: /./ }).first().fill('999');
	await page.getByRole('button', { name: 'Add to card' }).click();
	await expect(page.locator('[aria-invalid="true"]').first()).toBeVisible();
	await expect(page.getByRole('textbox', { name: 'Name' })).toHaveValue('Stretch daily');
	await page.locator('input[type="number"][aria-invalid="true"]').fill('3');
	await page.getByRole('button', { name: 'Add to card' }).click();
	await expect(page.getByRole('status')).toHaveText('Stretch daily is on the board.');
	expect(await boardNames(page)).toEqual(names.with(5, 'Stretch daily'));
	await page.goto('/me/habits');
	await expect(page.getByText('Stretch daily', { exact: true }).first()).toBeVisible();
});

test("another person's habit cannot be put on the board", async ({ browser, page }) => {
	await newMemberWithHabits(page, 8);
	await buildToBoard(page);
	const names = await boardNames(page);
	const mine = await boardButtons(page)
		.first()
		.evaluate((el) => (el as HTMLButtonElement).value);
	const other = await browser.newContext();
	const otherPage = await other.newPage();
	await newMemberWithHabits(otherPage, 9);
	await buildToBoard(otherPage);
	await boardButtons(otherPage).first().click();
	const foreign = await otherPage
		.locator('button[name="habitId"]')
		.evaluate((el) => (el as HTMLButtonElement).value);
	await other.close();

	await boardButtons(page).nth(1).click();
	const from = await page.locator('input[name="from"]').inputValue();
	expect(mine).toBe('0');
	const response = await page.request.post('/card/build/board?/place', {
		headers: { origin: new URL(page.url()).origin, accept: 'text/html' },
		form: { square: from, habitId: foreign }
	});
	expect(response.status()).toBe(400);
	expect(await response.text()).toContain('Pick from your habits.');
	await page.reload();
	expect(await boardNames(page)).toEqual(names);
});

test('the old Targets and Rewards addresses lead to the board', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await buildToBoard(page);
	for (const step of ['targets', 'rewards']) {
		await page.goto(`/card/build/${step}`);
		await expect(page).toHaveURL(/\/card\/build\/board$/);
	}
});

test('fill the rest keeps must-haves and ticks up to the number needed', async ({ page }) => {
	await newMemberWithHabits(page, 10);
	await startAtHabits(page);
	const musts = ['Drink water', 'Go biking'];
	for (const name of musts) await page.locator('label').filter({ hasText: name }).click();
	await page.getByRole('button', { name: 'Fill the rest', exact: true }).click();
	await expect(page.getByText('8 of 8 picked')).toBeVisible();
	for (const name of musts)
		await expect(page.getByRole('checkbox', { name: new RegExp(name) })).toBeChecked();
	await expect(page.getByRole('button', { name: 'Continue' })).toBeFocused();
	await expect(page.getByRole('button', { name: /Fill the rest/ })).toHaveCount(0);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/card\/build\/board$/);
});

test('fill the rest adds Quick start habits when the library is too small', async ({ page }) => {
	await newMemberWithHabits(page, 5);
	await startAtHabits(page);
	await page.getByRole('button', { name: 'Fill the rest (adds 3 Quick start habits)' }).click();
	await expect(page.getByText('8 of 8 picked')).toBeVisible();
	await expect(page.getByRole('checkbox')).toHaveCount(8);
});

test('fill the rest says how many habits are still needed', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await page.goto('/card/build/size');
	await waitForHydration(page);
	await chooseSize(page, /5×5/);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/card\/build\/habits$/);
	await waitForHydration(page);
	await page.getByRole('button', { name: 'Fill the rest (adds 2 Quick start habits)' }).click();
	await expect(page.getByRole('alert')).toHaveText(/Add 14 more habits to fill this card\./);
	await expect(page.getByText('10 of 24 picked')).toBeVisible();
});

test('fill the rest works without JavaScript, from an empty library', async ({ browser }) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	await newMemberWithoutJs(page);
	await page.goto('/card/build/size');
	await page.locator('label').filter({ hasText: '3×3' }).click();
	await page.getByRole('button', { name: 'Continue' }).click();
	await page.getByRole('button', { name: 'Fill the rest (adds 8 Quick start habits)' }).click();
	await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(8);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/card\/build\/board$/);
	await context.close();
});

test('going back to change one tick keeps the board', async ({ page }) => {
	await newMemberWithHabits(page, 9);
	await buildToBoard(page);
	const names = await boardNames(page);
	await page.getByRole('link', { name: 'Habits' }).click();
	await expect(page).toHaveURL(/\/card\/build\/habits$/);
	await waitForHydration(page);
	const added = page
		.locator('label')
		.filter({ has: page.getByRole('checkbox', { checked: false }) });
	const name = (await added.locator('.font-extrabold').innerText()).trim();
	await added.click();
	await page.locator('label').filter({ hasText: names[3] }).click();
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/card\/build\/board$/);
	expect(await boardNames(page)).toEqual(names.with(3, name));
});

test('a lost connection keeps the page and what was typed', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await buildToBoard(page);
	const names = await boardNames(page);
	await page.getByLabel('First bingo').fill('Ice cream');
	await page.context().setOffline(true);
	await boardButtons(page).first().click();
	await boardButtons(page).last().click();
	await expect(page.getByRole('alert')).toHaveText(
		/Not saved\. Check your connection and try again\./
	);
	expect(await boardNames(page)).toEqual(names);
	await expect(page.getByLabel('First bingo')).toHaveValue('Ice cream');
	await page.context().setOffline(false);
	await boardButtons(page).first().click();
	await boardButtons(page).last().click();
	await expect(page.getByRole('status')).toHaveText(/swapped places/);
	await expect(page.getByRole('alert')).toHaveCount(0);
});

test('the New habit form stays on the board and keeps its text', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await buildToBoard(page);
	await boardButtons(page).first().click();
	await page.getByText('Change habit').click();
	await page.getByText('New habit', { exact: true }).click();
	await expect(page.getByRole('link', { name: 'Cancel' })).toHaveCount(0);
	await page.getByRole('textbox', { name: 'Name' }).fill('Stretch daily');
	await fillRewards(page);
	await page.getByRole('button', { name: 'Save rewards' }).click();
	await expect(page.getByRole('status')).toHaveText('Rewards saved.');
	await expect(page.getByRole('textbox', { name: 'Name' })).toHaveValue('Stretch daily');
});

test('a missing reward is shown even when its fields were closed', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await buildToBoard(page);
	await page.getByText('Write your rewards').click();
	await expect(page.getByLabel('First bingo')).toBeHidden();
	await page.getByRole('button', { name: 'Start card' }).click();
	await expect(page.getByLabel('First bingo')).toBeFocused();
});

test('later steps redirect back until earlier ones are done', async ({ page }) => {
	await newMemberWithHabits(page, 8);
	await page.goto('/card/build/targets');
	await expect(page).toHaveURL(/\/card\/build\/size$/);
	await waitForHydration(page);
	await chooseSize(page, /3×3/);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/card\/build\/habits$/);
	await page.goto('/card/build/targets');
	await expect(page).toHaveURL(/\/card\/build\/habits$/);
});

test('an unknown step is not found', async ({ page }) => {
	await newMember(page);
	const response = await page.goto('/card/build/nonsense');
	expect(response?.status()).toBe(404);
});

test('starting over forgets the builder progress', async ({ page }) => {
	await newMember(page);
	await page.goto('/card/build/size');
	await waitForHydration(page);
	await chooseSize(page, /5×5/);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page).toHaveURL(/\/card\/build\/habits$/);
	await waitForHydration(page);
	await page.getByRole('button', { name: 'Start over' }).click();
	await expect(page).toHaveURL(/\/card\/build\/size$/);
	await expect(page.getByRole('radio', { name: /5×5/ })).not.toBeChecked();
});

test('signed-out visitors are sent to sign in', async ({ page }) => {
	await page.goto('/card/build/size');
	await expect(page).toHaveURL(/\/signin\?next=%2Fcard%2Fbuild%2Fsize$/);
});
