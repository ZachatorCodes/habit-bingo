import { expect, test, type Page } from '@playwright/test';
import {
	buildAndStartCard,
	createClimbers,
	expectNoHorizontalScroll,
	joinFrom,
	newMember,
	newMemberWithHabits,
	setClock,
	waitForHydration
} from './fixtures.ts';

// Three days left: each member of a new group brings 1, so two of them make a goal of 2.
const NOW = '2026-10-29T12:00:00Z';

const underWay = (page: Page) => page.getByRole('region', { name: 'October together' });
const reached = (page: Page) => page.getByRole('region', { name: 'You did it together' });

/** Logs a habit on Today that has nothing logged yet. */
async function logOne(page: Page) {
	await page.goto('/today');
	await waitForHydration(page);
	const fresh = page
		.getByRole('listitem')
		.filter({ has: page.getByRole('button', { name: /^Log / }) })
		.filter({ hasNot: page.getByRole('button', { name: /^Undo one / }) });
	const before = await fresh.count();
	await fresh.first().getByRole('button', { name: /^Log / }).click();
	await expect(fresh).toHaveCount(before - 1);
}

test('a group of one has no goal, and it appears when someone joins', async ({ page, browser }) => {
	await newMember(page);
	await setClock(page, NOW);
	const { groupPath, link } = await createClimbers(page);
	await page.goto(groupPath);
	await expect(page.getByRole('region', { name: 'Feed' })).toBeVisible();
	await expect(underWay(page)).toHaveCount(0);
	const { page: b } = await joinFrom(browser, link, true, NOW);
	await expect(underWay(b)).toContainText('0 of 2 check-ins');
	await page.reload();
	await expect(underWay(page)).toContainText('3 days left');
});

for (const js of [true, false])
	test(`friends reach the goal together, and cheer for it${js ? '' : ', without JavaScript'}`, async ({
		page,
		browser
	}) => {
		await newMemberWithHabits(page, 8);
		await setClock(page, NOW);
		await buildAndStartCard(page);
		const { groupPath, link } = await createClimbers(page);
		const { page: b } = await joinFrom(browser, link, js, NOW);

		await logOne(page);
		await page.goto(groupPath);
		await expect(underWay(page)).toContainText('1 of 2 check-ins');
		await expect(underWay(page)).toContainText('You added 1');
		await b.goto(groupPath);
		await expect(underWay(b)).toContainText('1 of 2 check-ins');
		await expect(underWay(b)).toContainText('You added 0');

		await logOne(page);
		await b.goto(groupPath);
		await expect(reached(b)).toContainText('2 check-ins, goal 2');
		await expect(reached(b)).toContainText('You added 0.');
		const post = b
			.getByRole('listitem')
			.filter({ hasText: "Reached October's goal together" })
			.filter({ hasText: 'Climbers' });
		await expect(post).toHaveCount(1);
		await post.locator('summary').click();
		await post.getByRole('button', { name: /^React with fire/ }).click();
		await expect(post.locator('summary')).toHaveAccessibleName('1 reaction, you reacted');

		await page.goto(groupPath);
		await expect(
			page.getByRole('listitem').filter({ hasText: "October's goal" }).locator('summary')
		).toHaveAccessibleName('1 reaction, add yours');
	});

test('a long group name fits a small phone', async ({ page, browser }) => {
	await newMemberWithHabits(page, 8);
	await setClock(page, NOW);
	await buildAndStartCard(page);
	const { groupPath, link } = await createClimbers(page);
	await joinFrom(browser, link, true, NOW);
	await page.goto(`${groupPath}/edit`);
	await waitForHydration(page);
	await page.getByRole('textbox', { name: 'Name' }).fill('W'.repeat(40));
	await page.getByRole('button', { name: 'Save changes' }).click();
	await page.waitForURL(/updated=1/);
	await page.setViewportSize({ width: 360, height: 740 });
	await expect(underWay(page)).toBeVisible();
	await expectNoHorizontalScroll(page);
	await logOne(page);
	await logOne(page);
	await page.goto(groupPath);
	await expect(reached(page)).toBeVisible();
	await expect(page.getByText("Reached October's goal together")).toBeVisible();
	await expectNoHorizontalScroll(page);
});
