import { expect, test, type Browser, type Page } from '@playwright/test';
import {
	buildAndStartCard,
	createClimbers,
	joinFrom,
	newMember,
	newMemberWithHabits,
	openSection,
	setClock,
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
