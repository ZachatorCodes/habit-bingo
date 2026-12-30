import { expect, test, type Browser, type Page } from '@playwright/test';
import {
	buildAndStartCard,
	createClimbers,
	expectNoHorizontalScroll,
	joinFrom,
	newMember,
	newMemberWithHabits,
	openSection,
	setClock,
	uniqueUsername,
	waitForHydration
} from './fixtures.ts';

const GOAL = 'Finish a book';
const NOW = '2026-10-20T12:00:00Z';

/** A starts a card and logs the monthly goal today; B shares a group with them. */
async function setup(page: Page, browser: Browser, js = true) {
	const a = await newMemberWithHabits(page, 8);
	await setClock(page, NOW);
	await buildAndStartCard(page);
	const { groupPath, link } = await createClimbers(page);
	await page.goto('/today');
	await waitForHydration(page);
	await openSection(page, 'More you can do');
	await page.getByRole('button', { name: `Log ${GOAL}` }).click();
	await expect(page.getByText('Done (1)')).toBeVisible();
	const b = await joinFrom(browser, link, js);
	await setClock(b.page, NOW);
	return { a, groupPath, b };
}

/** The address of A's day, from A's row in the group's member list. */
async function dayOf(page: Page, groupPath: string, username: string): Promise<string> {
	await page.goto(`${groupPath}?tab=members`);
	const href = await page
		.locator('a[href*="/members/"]')
		.filter({ hasText: username })
		.first()
		.getAttribute('href');
	return `/today/friends/${href!.split('/').at(-1)}`;
}

async function undoGoal(page: Page) {
	await page.goto('/today');
	await waitForHydration(page);
	await openSection(page, 'Done');
	await page.getByRole('button', { name: `Undo one ${GOAL}` }).click();
	await expect(page.getByText('Done (1)')).toHaveCount(0);
}

const logged = (page: Page) =>
	page.getByRole('listitem').filter({ hasText: GOAL }).filter({ hasText: 'logged' });

for (const js of [true, false])
	test(`react on a friend's day, and the group feed shows it${js ? '' : ', without JavaScript'}`, async ({
		page,
		browser
	}) => {
		const { a, groupPath, b } = await setup(page, browser, js);
		await b.page.goto(await dayOf(b.page, groupPath, a.username));
		if (js) await waitForHydration(b.page);
		await expect(b.page.getByRole('heading', { level: 1, name: a.username })).toBeVisible();
		await expect(
			b.page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Today' })
		).toHaveAttribute('aria-current', 'page');
		await logged(b.page).locator('summary').click();
		await logged(b.page).getByRole('button', { name: 'React with fire, 0' }).click();
		const mark = logged(b.page).locator('summary');
		await expect(mark).toHaveAccessibleName('1 reaction, you reacted');
		if (js) await expect(mark).toBeFocused();
		await page.goto(groupPath);
		await expect(logged(page).first().locator('summary')).toHaveAccessibleName(
			'1 reaction, add yours'
		);
		await b.page.context().close();
	});

test('someone you share no group with is not found', async ({ page, browser }) => {
	const { a, groupPath, b } = await setup(page, browser);
	const path = await dayOf(b.page, groupPath, a.username);
	await b.page.goto(path);
	const eventId = await b.page.locator('input[name="eventId"]').first().inputValue();
	const stranger = await (await browser.newContext()).newPage();
	await newMember(stranger);
	expect((await stranger.goto(path))!.status()).toBe(404);
	const post = await stranger.request.post(`${path}?/react`, {
		form: { eventId, icon: 'heart' },
		headers: { origin: new URL(stranger.url()).origin }
	});
	expect(post.status()).toBe(404);
	await stranger.context().close();
	await b.page.context().close();
});

test("reacting to a post that has gone says so on the friend's page", async ({ page, browser }) => {
	const { a, groupPath, b } = await setup(page, browser);
	await b.page.goto(await dayOf(b.page, groupPath, a.username));
	await waitForHydration(b.page);
	await undoGoal(page);
	await logged(b.page).locator('summary').click();
	await logged(b.page).getByRole('button', { name: 'React with fire, 0' }).click();
	await expect(b.page.getByRole('alert')).toHaveText('That post is no longer there.');
	await expect(b.page.getByRole('alert')).toBeFocused();
	await expect(logged(b.page)).toHaveCount(0);
	await b.page.context().close();
});

const friends = (page: Page) => page.getByRole('region', { name: 'Friends today' });

async function onToday(page: Page) {
	await page.goto('/today');
	await waitForHydration(page);
}

test('Today shows who logged, after your own habits', async ({ page, browser }) => {
	const { a, b } = await setup(page, browser);
	await onToday(page);
	// B has not logged: just a name. The row sits between what is due and the folded lists.
	await expect(
		friends(page).getByRole('link', { name: b.member.username, exact: true })
	).toBeVisible();
	const top = async (name: string) =>
		(await page.getByRole('heading', { name, exact: false }).first().boundingBox())!.y;
	expect(await top('Do today')).toBeLessThan(await top('Friends today'));
	expect(await top('Friends today')).toBeLessThan(await top('More you can do'));

	// B has no card yet, and sees A's check.
	await onToday(b.page);
	const face = friends(b.page).getByRole('link', { name: `${a.username}, logged today` });
	await expect(face).toBeVisible();
	await undoGoal(page);
	await onToday(b.page);
	await expect(friends(b.page).getByRole('link', { name: a.username, exact: true })).toBeVisible();
	await b.page.context().close();
});

test('no friends, or an earlier day: no row', async ({ page, browser }) => {
	const { b } = await setup(page, browser);
	// The card started today, so look from the next day.
	await setClock(page, '2026-10-21T12:00:00Z');
	await onToday(page);
	await expect(friends(page)).toBeVisible();
	await page.getByRole('link', { name: /Yesterday/ }).click();
	await expect(page).toHaveURL(/day=2026-10-20/);
	await expect(friends(page)).toHaveCount(0);

	const alone = await (await browser.newContext()).newPage();
	await newMember(alone);
	await onToday(alone);
	await expect(alone.getByRole('heading', { level: 1 })).toBeVisible();
	await expect(friends(alone)).toHaveCount(0);
	await alone.context().close();
	await b.page.context().close();
});

test("a face opens the friend's day over Today, by keyboard too", async ({ page, browser }) => {
	const { a, b } = await setup(page, browser);
	await onToday(b.page);
	const face = friends(b.page).getByRole('link', { name: `${a.username}, logged today` });
	const popUp = b.page.getByRole('dialog', { name: a.username });
	await face.focus();
	await b.page.keyboard.press('Enter');
	await expect(popUp).toBeVisible();
	await expect(b.page).toHaveURL(/\/today$/);

	const mark = logged(b.page).locator('summary');
	await mark.focus();
	await b.page.keyboard.press('Enter');
	await logged(b.page).getByRole('button', { name: 'React with heart, 0' }).focus();
	await b.page.keyboard.press('Enter');
	await expect(mark).toHaveAccessibleName('1 reaction, you reacted');
	await expect(mark).toBeFocused();
	await expect(popUp).toBeVisible();
	await b.page.keyboard.press('Escape');
	await expect(popUp).toBeHidden();
	await expect(face).toBeFocused();

	await face.click();
	await expect(mark).toHaveAccessibleName('1 reaction, you reacted');
	await b.page.goBack();
	await expect(popUp).toBeHidden();
	await expect(b.page).toHaveURL(/\/today$/);
	await b.page.context().close();
});

test('the pop-up says when a post has gone, and closes when the friend has', async ({
	page,
	browser
}) => {
	const { a, groupPath, b } = await setup(page, browser);
	await onToday(b.page);
	await friends(b.page)
		.getByRole('link', { name: `${a.username}, logged today` })
		.click();
	const popUp = b.page.getByRole('dialog', { name: a.username });
	await expect(popUp).toBeVisible();
	await undoGoal(page);
	const react = async (item: ReturnType<typeof logged>) => {
		await item.locator('summary').click();
		await item.getByRole('button', { name: 'React with fire, 0' }).click();
	};
	await react(logged(b.page));
	await expect(popUp.getByRole('alert')).toHaveText('That post is no longer there.');
	await expect(logged(b.page)).toHaveCount(0);

	// A leaves the only shared group: nothing of theirs stays on screen.
	await page.goto(`${groupPath}?tab=members`);
	await waitForHydration(page);
	await page.getByRole('button', { name: 'Leave group' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Leave group' }).click();
	await expect(page).toHaveURL(/\/groups$/);
	await react(popUp.getByRole('listitem').first());
	await expect(popUp).toBeHidden();
	await expect(b.page).toHaveURL(/\/today$/);
	await expect(friends(b.page)).toHaveCount(0);
	// B has no card and no friends left: the page's heading is what remains.
	await expect(b.page.getByRole('heading', { level: 1 })).toBeFocused();
	await b.page.context().close();
});

test('closing the pop-up before a reaction is saved leaves Today as it is', async ({
	page,
	browser
}) => {
	const { a, b } = await setup(page, browser);
	await onToday(b.page);
	const errors: Error[] = [];
	b.page.on('pageerror', (error) => errors.push(error));
	let release = () => {};
	const held = new Promise<void>((done) => (release = done));
	await b.page.route(/\?\/react/, async (route) => {
		await held;
		await route.continue();
	});
	const face = friends(b.page).getByRole('link', { name: `${a.username}, logged today` });
	await face.click();
	await logged(b.page).locator('summary').click();
	await logged(b.page).getByRole('button', { name: 'React with fire, 0' }).click();
	await b.page.keyboard.press('Escape');
	await expect(b.page.getByRole('dialog')).toHaveCount(0);
	const saved = b.page.waitForResponse(/\?\/react/);
	release();
	await saved;
	await expect(face).toBeFocused();
	await expect(b.page.getByRole('dialog')).toHaveCount(0);
	await face.click();
	await expect(logged(b.page).locator('summary')).toHaveAccessibleName('1 reaction, you reacted');
	expect(errors).toEqual([]);
	await b.page.context().close();
});

test('two quick reactions keep one', async ({ page, browser }) => {
	const { a, b } = await setup(page, browser);
	await onToday(b.page);
	await friends(b.page)
		.getByRole('link', { name: `${a.username}, logged today` })
		.click();
	for (const icon of ['fire', 'star']) {
		await logged(b.page).locator('summary').click();
		await logged(b.page)
			.getByRole('button', { name: new RegExp(`^React with ${icon}`) })
			.click();
	}
	const mark = logged(b.page).locator('summary');
	await expect(mark).toHaveAccessibleName('1 reaction, you reacted');
	await expect(mark.locator('[data-reaction="star"]')).toBeVisible();
	await b.page.context().close();
});

test("without JavaScript a face opens the friend's page", async ({ page, browser }) => {
	const { a, b } = await setup(page, browser, false);
	await b.page.goto('/today');
	await friends(b.page)
		.getByRole('link', { name: `${a.username}, logged today` })
		.click();
	await expect(b.page).toHaveURL(/\/today\/friends\//);
	await expect(b.page.getByRole('heading', { level: 1, name: a.username })).toBeVisible();
	await b.page.context().close();
});

test('many friends and long names fit a small phone', async ({ page, browser }) => {
	const { a, b } = await setup(page, browser);
	await b.page.setViewportSize({ width: 360, height: 740 });
	await onToday(b.page);
	// Signing up 23 people takes minutes, so the row's own item is repeated in the page.
	await friends(b.page)
		.locator('li')
		.evaluate((li, name) => {
			for (let i = 0; i < 22; i++) {
				const copy = li.cloneNode(true) as HTMLElement;
				copy.innerHTML = copy.innerHTML.replaceAll(name, 'w'.repeat(30));
				li.after(copy);
			}
		}, a.username);
	const faces = friends(b.page).getByRole('link');
	await expect(faces).toHaveCount(23);
	for (const box of await faces.evaluateAll((els) =>
		els.map((e) => e.getBoundingClientRect().toJSON())
	)) {
		expect(box.width).toBeGreaterThanOrEqual(44);
		expect(box.height).toBeGreaterThanOrEqual(44);
	}
	await expectNoHorizontalScroll(b.page);
	await b.page.context().close();
});

test('a dropped connection after reacting keeps the pop-up open', async ({ page, browser }) => {
	const { a, b } = await setup(page, browser);
	await onToday(b.page);
	await friends(b.page)
		.getByRole('link', { name: `${a.username}, logged today` })
		.click();
	await b.page.route(/refresh=/, (route) => route.abort());
	const react = async (icon: string) => {
		await logged(b.page).locator('summary').click();
		await logged(b.page)
			.getByRole('button', { name: new RegExp(`^React with ${icon}`) })
			.click();
	};
	await react('fire');
	const popUp = b.page.getByRole('dialog', { name: a.username });
	await expect(popUp.getByRole('alert')).toHaveText(
		'Your reaction was saved, but this page could not update.'
	);
	await expect(logged(b.page)).toBeVisible();
	await b.page.unroute(/refresh=/);
	await react('star');
	await expect(logged(b.page).locator('summary')).toHaveAccessibleName('1 reaction, you reacted');
	await expect(popUp.getByRole('alert')).toHaveCount(0);
	await b.page.context().close();
});

test('focus stays on a face that moves while its day is open', async ({ page, browser }) => {
	const { a, groupPath, b } = await setup(page, browser);
	await page.goto(`${groupPath}?tab=members`);
	const link = await page.getByRole('textbox', { name: 'Invite link' }).inputValue();
	const c = await (await browser.newContext()).newPage();
	// Sorts before every other test name, so A's face moves behind it.
	const first = `a${uniqueUsername().slice(1)}`;
	await newMember(c, first);
	await c.goto(link);
	await waitForHydration(c);
	await c.getByRole('button', { name: 'Join', exact: true }).click();
	await expect(c).toHaveURL(/\/groups\/[^/]+$/);

	await onToday(b.page);
	const faces = friends(b.page).getByRole('link');
	await expect(faces.first()).toHaveAccessibleName(`${a.username}, logged today`);
	await faces.first().focus();
	await b.page.keyboard.press('Enter');
	await expect(b.page.getByRole('dialog')).toBeVisible();
	await undoGoal(page);
	await b.page.keyboard.press('Escape');
	await expect(faces.first()).toHaveAccessibleName(first);
	await expect(faces.nth(1)).toHaveAccessibleName(a.username);
	await expect(faces.nth(1)).toBeFocused();
	await c.context().close();
	await b.page.context().close();
});
