import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import {
	newMemberWithHabits,
	newMemberWithoutJs,
	signIn,
	uniqueUsername,
	waitForHydration
} from './fixtures.ts';

const PASSWORD = 'a long new password 1';

/** A fresh, onboarded user from the open invite, signed in on `page` and looking at /me. */
async function newUser(page: Page): Promise<{ username: string }> {
	const username = uniqueUsername();
	await page.goto('/join/E2E-OPEN');
	await waitForHydration(page);
	await page.getByLabel('Username').fill(username);
	await page.getByLabel('Display name').fill('Me Tester');
	await page.getByLabel('Password').fill(PASSWORD);
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page).toHaveURL(/\/onboarding$/);
	await waitForHydration(page);
	await page.getByRole('button', { name: "Let's go" }).click();
	// Onboarding ends on the habit library Quick start (spec §4.2 step 2).
	await expect(page).toHaveURL(/\/me\/habits\?welcome=1$/);
	await page.goto('/me');
	await waitForHydration(page);
	return { username };
}

/** Opens one of the Me sections by its address. */
async function openSection(page: Page, section: string) {
	await page.goto(`/me?section=${section}`);
	await waitForHydration(page);
}

/** A second "device" carrying a copy of `a`'s cookies, already on /me. */
async function copyDevice(browser: Browser, a: BrowserContext): Promise<Page> {
	const b = await browser.newContext();
	await b.addCookies(await a.cookies());
	const pageB = await b.newPage();
	await pageB.goto('/me');
	await expect(pageB).toHaveURL(/\/me$/);
	return pageB;
}

test('the Me page shows the profile and no Google rows when Google is off', async ({ page }) => {
	const { username } = await newUser(page);
	await expect(page.getByRole('heading', { level: 1, name: 'Me Tester' })).toBeVisible();
	await expect(page.getByText(`@${username}`).first()).toBeVisible();
	await openSection(page, 'password');
	await expect(page.getByRole('button', { name: /Google/ })).toHaveCount(0);
	const nav = page.getByRole('navigation', { name: 'Main' });
	await expect(nav.getByRole('link', { name: 'Me' })).toHaveAttribute('aria-current', 'page');
	await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
});

test('the profile can be changed', async ({ page }) => {
	await newUser(page);
	await openSection(page, 'avatar');
	// Click the visible label: the radio itself is visually hidden.
	await page
		.locator('label')
		.filter({ has: page.getByRole('radio', { name: 'Cactus', exact: true }) })
		.click();
	await expect(page.getByRole('radio', { name: 'Cactus', exact: true })).toBeChecked();
	await page.getByRole('button', { name: 'Save avatar' }).click();
	await expect(page.getByText('Avatar saved.')).toBeVisible();

	await openSection(page, 'profile');
	await page.getByLabel('Display name').fill('  Renamed  ');
	await page.getByRole('button', { name: 'Save profile' }).click();
	await expect(page.getByText('Profile saved.')).toBeVisible();
	await expect(page).toHaveURL(/section=profile/);
	await page.reload();
	await expect(page.getByLabel('Display name')).toHaveValue('Renamed');
	await expect(page.getByRole('heading', { level: 1, name: 'Renamed' })).toBeVisible();

	await page.getByLabel('Display name').fill(' ');
	await page.getByRole('button', { name: 'Save profile' }).click();
	const name = page.getByLabel('Display name');
	await expect(name).toHaveAccessibleDescription(/Enter a display name\./);
	await expect(name).toBeFocused();
});

test('an ordinary name stays whole on a small phone', async ({ page }) => {
	await newUser(page);
	await page.setViewportSize({ width: 360, height: 740 });
	await openSection(page, 'profile');
	await page.getByLabel('Display name').fill('Christopher');
	await page.getByRole('button', { name: 'Save profile' }).click();
	const name = page.getByRole('heading', { level: 1, name: 'Christopher' });
	await expect(name).toBeVisible();
	expect(
		await name.evaluate((el) => {
			const text = document.createRange();
			text.selectNodeContents(el);
			return new Set([...text.getClientRects()].map((box) => box.top)).size;
		})
	).toBe(1);
});

test('settings show that week start applies from the next card', async ({ page }) => {
	await newUser(page);
	await openSection(page, 'settings');
	const weekStart = page.getByRole('radiogroup', { name: 'Week starts on' });
	await expect(weekStart).toHaveAccessibleDescription('Applies from your next card.');
	await page.getByLabel('Timezone').selectOption('Asia/Tokyo');
	await weekStart.getByRole('radio', { name: 'Sunday' }).check();
	await page.getByRole('button', { name: 'Save settings' }).click();
	await expect(page.getByText('Settings saved.')).toBeVisible();
	await page.reload();
	await expect(page.getByLabel('Timezone')).toHaveValue('Asia/Tokyo');
	await expect(weekStart.getByRole('radio', { name: 'Sunday' })).toBeChecked();
});

test('a breached-looking short password is rejected with the policy message', async ({ page }) => {
	await newUser(page);
	await openSection(page, 'password');
	await page.getByLabel('Current password').fill(PASSWORD);
	await page.getByLabel('New password').fill('short');
	await page.getByRole('button', { name: 'Change password' }).click();
	const field = page.getByLabel('New password');
	await expect(field).toHaveAccessibleDescription(/Use at least 10 characters\./);
	await expect(field).toBeFocused();
	// Passwords are never echoed back.
	await expect(page.getByLabel('Current password')).toHaveValue('');
	await expect(field).toHaveValue('');
});

test('a wrong current password is reported on that field', async ({ page }) => {
	await newUser(page);
	await openSection(page, 'password');
	await page.getByLabel('Current password').fill('not my password at all');
	await page.getByLabel('New password').fill('another long password 2');
	await page.getByRole('button', { name: 'Change password' }).click();
	await expect(page.getByLabel('Current password')).toHaveAccessibleDescription(
		/That's not your current password\./
	);
});

test('changing the password signs out other devices', async ({ page, context, browser }) => {
	const { username } = await newUser(page);
	const pageB = await copyDevice(browser, context);

	await openSection(page, 'password');
	await page.getByLabel('Current password').fill(PASSWORD);
	await page.getByLabel('New password').fill('another long password 2');
	await page.getByRole('button', { name: 'Change password' }).click();
	await expect(page.getByText('Password changed. Other devices are signed out.')).toBeVisible();

	// This device stays signed in; the copied cookie is dead (Review Focus 4).
	await page.goto('/me');
	await expect(page).toHaveURL(/\/me$/);
	await pageB.goto('/me');
	await expect(pageB).toHaveURL(/\/signin\?next=%2Fme$/);
	await pageB.context().close();

	await page.getByRole('button', { name: 'Sign out', exact: true }).click();
	await expect(page).toHaveURL(/\/$/);
	await signIn(page, username, 'another long password 2');
	await expect(page).toHaveURL(/\/today$/);
});

test('sign out everywhere ends every session', async ({ page, context, browser }) => {
	await newUser(page);
	const pageB = await copyDevice(browser, context);

	await openSection(page, 'sessions');
	await page.getByRole('button', { name: 'Sign out everywhere' }).click();
	await expect(page).toHaveURL(/\/signin$/);
	await page.goto('/me');
	await expect(page).toHaveURL(/\/signin\?next=%2Fme$/);
	await pageB.goto('/me');
	await expect(pageB).toHaveURL(/\/signin\?next=%2Fme$/);
	await pageB.context().close();
});

test('delete account requires typing the username and then signs you out', async ({
	page,
	context
}) => {
	const { username } = await newUser(page);
	const confirm = page.getByLabel('Type your username to confirm');
	await page.getByRole('link', { name: 'Delete my account' }).click();
	await expect(confirm).toBeVisible();

	await page.getByRole('button', { name: 'Delete my account' }).click();
	await expect(confirm).toHaveAccessibleDescription(/That doesn't match your username\./);
	await expect(confirm).toBeFocused();

	await confirm.fill('someone_else');
	await page.getByRole('button', { name: 'Delete my account' }).click();
	await expect(confirm).toHaveAccessibleDescription(/That doesn't match your username\./);
	await expect(page).toHaveURL(/\/me\?section=delete$/);

	await confirm.fill(username.toUpperCase());
	await page.getByRole('button', { name: 'Delete my account' }).click();
	await expect(page).toHaveURL(/\/$/);
	expect((await context.cookies()).some((c) => c.name.endsWith('hb.session_token'))).toBe(false);
	await page.goto('/me');
	await expect(page).toHaveURL(/\/signin/);

	await signIn(page, username, PASSWORD);
	await expect(page.getByRole('alert')).toHaveText(/Wrong username or password\./);
});

test('Me is a short list that opens one section at a time', async ({ page }, info) => {
	await newMemberWithHabits(page, 8);
	await page.goto('/me');
	await waitForHydration(page);
	const list = page.getByRole('navigation', { name: 'Me' });
	const wide = info.project.name === 'desktop';
	await expect(list.getByRole('link')).toHaveText([
		/^\s*Habit library\s+8 habits/,
		/^\s*History/,
		/^\s*Profile/,
		/^\s*Settings/,
		/^\s*Password\s+How/,
		/^\s*Sessions/
	]);
	// From 1024px the first section is already open beside the list.
	await expect(page.getByLabel('Display name')).toBeVisible({ visible: wide });

	await list.getByRole('link', { name: /Settings/ }).click();
	await expect(page).toHaveURL(/\/me\?section=settings$/);
	await expect(page.getByLabel('Timezone')).toBeVisible();
	await expect(page.getByLabel('Display name')).toHaveCount(0);
	await expect(list).toBeVisible({ visible: wide });
	const back = page.locator('main').getByRole('link', { name: 'Me', exact: true });
	if (wide) {
		await expect(back).toBeHidden();
		await expect(list.getByRole('link', { name: /Settings/ })).toHaveAttribute(
			'aria-current',
			'page'
		);
	} else {
		await back.click();
		await expect(page).toHaveURL(/\/me$/);
		await expect(list).toBeVisible();
	}

	await page.goto('/me?section=nonsense');
	await expect(list).toBeVisible();
	await page.goto('/me?error=access_denied');
	await expect(page.getByRole('alert')).toHaveText(/Linking Google didn't work\. Try again\./);
	await expect(page.getByLabel('Current password')).toBeVisible();
});

test('a section keeps its error without JavaScript', async ({ browser }) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	await newMemberWithoutJs(page);
	await page.goto('/me?section=password');
	await page.getByLabel('Current password').fill('not my password at all');
	await page.getByLabel('New password').fill('another long password 2');
	await page.getByRole('button', { name: 'Change password' }).click();
	await expect(page).toHaveURL(/section=password/);
	await expect(page.getByLabel('Current password')).toHaveAccessibleDescription(
		/That's not your current password\./
	);
	await context.close();
});

for (const action of [
	'profile',
	'avatar',
	'settings',
	'changePassword',
	'setPassword',
	'linkGoogle',
	'unlinkGoogle',
	'signOutEverywhere',
	'deleteAccount'
]) {
	test(`signed-out posts to the ${action} action are sent to sign in`, async ({ request }) => {
		const response = await request.post(`/me?/${action}`, {
			form: { confirmUsername: 'e2e_member' },
			headers: { origin: 'http://localhost:4173', accept: 'text/html' },
			maxRedirects: 0
		});
		expect(response.status()).toBe(303);
		expect(response.headers()['location']).toMatch(/^\/signin/);
	});
}

test('linking Google without Google configured is refused', async ({ page }) => {
	await newUser(page);
	const response = await page.request.post('/me?/linkGoogle', {
		form: {},
		headers: { origin: 'http://localhost:4173', accept: 'text/html' },
		maxRedirects: 0
	});
	expect(response.status()).toBe(404);
});
