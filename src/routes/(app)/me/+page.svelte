<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { resolve } from '$app/paths';
	import Button from '#lib/components/ui/Button.svelte';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import Notice from '#lib/components/ui/Notice.svelte';
	import Icon from '#lib/components/ui/Icon.svelte';
	import IconPicker from '#lib/components/ui/IconPicker.svelte';
	import TextField from '#lib/components/ui/TextField.svelte';
	import { page } from '$app/state';
	import PhotoForm from '#lib/components/profile/PhotoForm.svelte';
	import Avatar from '#lib/components/ui/Avatar.svelte';
	import Books from 'phosphor-svelte/lib/Books';
	import ClockCounterClockwise from 'phosphor-svelte/lib/ClockCounterClockwise';
	import Devices from 'phosphor-svelte/lib/Devices';
	import GearSix from 'phosphor-svelte/lib/GearSix';
	import Key from 'phosphor-svelte/lib/Key';
	import User from 'phosphor-svelte/lib/User';
	import Seo from '#lib/components/ui/Seo.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Section = 'avatar' | 'profile' | 'settings' | 'password' | 'methods' | 'delete';

	const errorsFor = (section: Section): Record<string, string> =>
		form?.section === section && 'errors' in form ? (form.errors ?? {}) : {};
	const valuesFor = (section: Section): Record<string, string> =>
		form?.section === section && 'values' in form ? (form.values ?? {}) : {};
	const savedIn = (section: Section) => form?.section === section && 'saved' in form;

	const avatarErrors = $derived(errorsFor('avatar'));
	const profileErrors = $derived(errorsFor('profile'));
	const settingsErrors = $derived(errorsFor('settings'));
	const passwordErrors = $derived(errorsFor('password'));
	const methodErrors = $derived(errorsFor('methods'));
	const deleteErrors = $derived(errorsFor('delete'));

	/** The chosen icon; none while a photo is used instead. */
	let avatar = $derived(data.profile.photo ? '' : data.profile.avatarIcon);
	// svelte-ignore state_referenced_locally
	let timezone = $state(data.settings.timezone);
	// svelte-ignore state_referenced_locally
	let weekStartsOn = $state(data.settings.weekStartsOn);

	/**
	 * Applies the result, then moves focus to the first problem or the confirmation, so it is
	 * announced. Password forms are cleared afterwards; passwords never come back from the server.
	 */
	const focusResult =
		(reset: boolean): SubmitFunction =>
		({ formElement }) =>
		async ({ update }) => {
			const section = formElement.closest('section');
			await update({ reset });
			section
				?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"], [role="status"]')
				?.focus();
		};

	const inner = 'flex flex-col gap-4 p-5 md:p-6';
	const heading = 'text-xl font-extrabold';
	const select =
		'w-full rounded-[14px] border border-control bg-surface px-4 py-2.5 text-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink';

	const me = resolve('/(app)/me');
	const passwordTitle = $derived(data.googleEnabled ? 'Password and Google' : 'Password');
	const rows = $derived([
		{
			href: resolve('/(app)/me/habits'),
			icon: Books,
			type: 'learning',
			title: 'Habit library',
			text: `${data.habitCount} ${data.habitCount === 1 ? 'habit' : 'habits'}`
		},
		{
			href: resolve('/(app)/me/history'),
			icon: ClockCounterClockwise,
			type: 'mind',
			title: 'History',
			text: 'Finished months and recaps'
		},
		{ section: 'profile', icon: User, type: 'social', title: 'Profile', text: 'Display name' },
		{
			section: 'settings',
			icon: GearSix,
			type: 'health',
			title: 'Settings',
			text: 'Timezone and week start'
		},
		{
			section: 'password',
			icon: Key,
			type: 'home',
			title: passwordTitle,
			text: 'How you sign in'
		},
		{
			section: 'sessions',
			icon: Devices,
			type: 'creative',
			title: 'Sessions',
			text: 'Sign out everywhere'
		}
	]);
	/** From 1024px a section always shows beside the list, starting with Profile. */
	const shown = $derived(data.section ?? 'profile');
	const link = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink';
</script>

<Seo
	title="Me"
	description="Your Habit Bingo card and check-ins."
	path={page.url.pathname}
	noindex
/>

{#snippet saved(message: string)}
	<p role="status" tabindex="-1" class="type-home rounded-row bg-tint px-4 py-3 font-bold text-ink">
		<Icon name="check-circle" class="text-ink" />
		{message}
	</p>
{/snippet}

{#snippet problem(message: string | undefined)}
	{#if message}
		<Notice tone="error">{message}</Notice>
	{/if}
{/snippet}

<!-- On phones the button takes its own row, so the name has room to stay whole. -->
<PageHeader
	title={data.profile.name}
	summary="@{data.profile.displayUsername}"
	class="max-md:flex-wrap"
>
	{#snippet leading()}<Avatar
			icon={data.profile.avatarIcon}
			photo={data.profile.photo}
			size={72}
		/>{/snippet}
	{#snippet aside()}
		<Button
			href="{me}?section=avatar"
			variant="secondary"
			class="px-4! text-sm max-md:w-full md:shrink-0"
		>
			Change avatar
		</Button>
	{/snippet}
</PageHeader>

<div class="lg:grid lg:grid-cols-[400px_minmax(0,1fr)] lg:items-start lg:gap-9">
	<!-- eslint-disable svelte/no-navigation-without-resolve -- resolve() can't carry the ?section= query -->
	<div class={data.section ? 'hidden lg:block' : ''}>
		<nav aria-label="Me" class="panel px-3.5 py-1.5">
			<ul class="divide-y divide-line">
				{#each rows as row (row.title)}
					<li>
						<a
							href={row.href ?? `${me}?section=${row.section}`}
							aria-current={row.section && row.section === data.section ? 'page' : undefined}
							class="flex min-h-16 items-center gap-3 rounded-tile py-2.5 {link}"
						>
							<span
								aria-hidden="true"
								class="type-{row.type} grid size-[42px] shrink-0 place-items-center rounded-[12px] bg-tint"
							>
								<row.icon weight="duotone" size={24} />
							</span>
							<span class="min-w-0 flex-1">
								<span class="block leading-tight font-bold">{row.title}</span>
								<span class="mt-0.5 block text-[13px] leading-tight text-muted">{row.text}</span>
							</span>
							{#if row.section === shown}
								<span aria-hidden="true" class="hidden size-2 rounded-full bg-ink lg:block"></span>
							{/if}
							<Icon name="caret-right" class={row.section === shown ? 'lg:hidden' : ''} />
						</a>
					</li>
				{/each}
			</ul>
		</nav>
		<div class="mt-4 flex flex-wrap items-center gap-5">
			<form method="POST" action="/signout">
				<Button type="submit" variant="secondary">Sign out</Button>
			</form>
			<a
				href="{me}?section=delete"
				class="inline-flex min-h-11 items-center text-sm font-bold underline underline-offset-4 {link}"
			>
				Delete my account
			</a>
		</div>
	</div>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->

	<div class={data.section ? '' : 'hidden lg:block'}>
		<a
			href={me}
			class="mb-2 inline-flex min-h-11 items-center gap-1 font-bold underline-offset-4 hover:underline lg:hidden {link}"
		>
			<Icon name="arrow-left" /> Me
		</a>
		<section aria-labelledby="section-heading" class="panel">
			{#if shown === 'avatar'}
				<PhotoForm icon={data.profile.avatarIcon} photo={data.profile.photo} result={form}>
					{#snippet notice()}
						{#if savedIn('avatar')}{@render saved(String(form?.saved))}{/if}
						{@render problem(avatarErrors.photo)}
					{/snippet}
					<form
						method="POST"
						action="?/avatar&section=avatar"
						class="flex flex-col gap-4"
						use:enhance={focusResult(false)}
					>
						<IconPicker
							name="avatarIcon"
							bind:value={avatar}
							options={data.avatars}
							label="Or use an icon"
							error={avatarErrors.avatarIcon}
						/>
						<Button type="submit" class="self-start">Save avatar</Button>
					</form>
				</PhotoForm>
			{:else if shown === 'profile'}
				<form
					method="POST"
					action="?/profile&section=profile"
					class={inner}
					use:enhance={focusResult(false)}
				>
					<h2 id="section-heading" class={heading}>Profile</h2>
					{#if savedIn('profile')}{@render saved('Profile saved.')}{/if}
					<div class="flex flex-col gap-0.5">
						<span class="font-extrabold">Username</span>
						<p class="break-words">@{data.profile.displayUsername}</p>
						<p class="text-sm text-muted">Your username can't be changed.</p>
					</div>
					<TextField
						label="Display name"
						name="name"
						autocomplete="nickname"
						hint="How your friends will see you."
						value={valuesFor('profile').name ?? data.profile.name}
						error={profileErrors.name}
					/>
					<Button type="submit" class="self-start">Save profile</Button>
				</form>
			{:else if shown === 'settings'}
				<form
					method="POST"
					action="?/settings&section=settings"
					class={inner}
					use:enhance={focusResult(false)}
				>
					<h2 id="section-heading" class={heading}>Settings</h2>
					{#if savedIn('settings')}{@render saved('Settings saved.')}{/if}
					<div class="flex flex-col gap-1.5">
						<label for="timezone" class="font-extrabold">Timezone</label>
						<select
							id="timezone"
							name="timezone"
							bind:value={timezone}
							aria-invalid={settingsErrors.timezone ? 'true' : undefined}
							aria-describedby={settingsErrors.timezone ? 'timezone-error' : undefined}
							class={select}
						>
							{#each data.timezones as zone (zone)}
								<option value={zone}>{zone.replaceAll('_', ' ')}</option>
							{/each}
						</select>
						{#if settingsErrors.timezone}
							<p id="timezone-error" class="text-sm font-bold text-ink">
								<Icon name="warning" />
								{settingsErrors.timezone}
							</p>
						{/if}
					</div>
					<div
						role="radiogroup"
						aria-labelledby="week-start-label"
						aria-invalid={settingsErrors.weekStartsOn ? 'true' : undefined}
						aria-describedby={['week-start-hint', settingsErrors.weekStartsOn && 'week-start-error']
							.filter(Boolean)
							.join(' ')}
						class="flex flex-col gap-1.5"
					>
						<span id="week-start-label" class="font-extrabold">Week starts on</span>
						<p id="week-start-hint" class="text-sm text-muted">Applies from your next card.</p>
						<div class="flex flex-wrap gap-3">
							{#each [{ value: 'monday', label: 'Monday' }, { value: 'sunday', label: 'Sunday' }] as option (option.value)}
								<label
									class="type-home flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-control bg-surface px-4 py-2 font-bold has-checked:border-ink has-checked:bg-tint has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
								>
									<input
										type="radio"
										name="weekStartsOn"
										value={option.value}
										bind:group={weekStartsOn}
										class="size-4 accent-ink"
									/>
									{option.label}
								</label>
							{/each}
						</div>
						{#if settingsErrors.weekStartsOn}
							<p id="week-start-error" class="text-sm font-bold text-ink">
								<Icon name="warning" />
								{settingsErrors.weekStartsOn}
							</p>
						{/if}
					</div>
					<Button type="submit" class="self-start">Save settings</Button>
				</form>
			{:else if shown === 'password'}
				<div class={inner}>
					<h2 id="section-heading" class={heading}>{passwordTitle}</h2>
					{@render problem(data.googleLinkError ?? undefined)}
					{#if data.methods.password}
						<form
							method="POST"
							action="?/changePassword&section=password"
							class="flex flex-col gap-4"
							use:enhance={focusResult(true)}
						>
							{#if savedIn('password')}
								{@render saved('Password changed. Other devices are signed out.')}
							{/if}
							{@render problem(passwordErrors.form)}
							<TextField
								label="Current password"
								name="currentPassword"
								type="password"
								autocomplete="current-password"
								error={passwordErrors.currentPassword}
							/>
							<TextField
								label="New password"
								name="newPassword"
								type="password"
								autocomplete="new-password"
								hint="At least 10 characters. Changing it signs out your other devices."
								error={passwordErrors.newPassword}
							/>
							<Button type="submit" class="self-start">Change password</Button>
						</form>
					{:else}
						<form
							method="POST"
							action="?/setPassword&section=password"
							class="flex flex-col gap-4"
							use:enhance={focusResult(true)}
						>
							{#if savedIn('password')}
								{@render saved('Password set. You can now sign in with your username.')}
							{/if}
							<p class="text-muted">Add a password so you can sign in with your username too.</p>
							<TextField
								label="New password"
								name="newPassword"
								type="password"
								autocomplete="new-password"
								hint="At least 10 characters."
								error={passwordErrors.newPassword}
							/>
							<Button type="submit" class="self-start">Set password</Button>
						</form>
					{/if}
					{#if data.googleEnabled}
						<div class="flex flex-col gap-4 border-t border-line pt-4">
							{#if savedIn('methods')}{@render saved('Google is unlinked.')}{/if}
							{@render problem(methodErrors.google)}
							<p>
								<span class="font-extrabold">Password:</span>
								{data.methods.password ? 'set' : 'not set'}
							</p>
							<div class="flex flex-wrap items-center justify-between gap-3">
								<p>
									<span class="font-extrabold">Google:</span>
									{data.methods.google ? 'linked' : 'not linked'}
								</p>
								{#if data.methods.google}
									<form
										method="POST"
										action="?/unlinkGoogle&section=password"
										use:enhance={focusResult(false)}
									>
										<Button type="submit" variant="secondary">Unlink Google</Button>
									</form>
								{:else}
									<!-- Not enhanced: it leaves for Google's sign-in page. -->
									<form method="POST" action="?/linkGoogle&section=password">
										<Button type="submit" variant="secondary">Link Google</Button>
									</form>
								{/if}
							</div>
						</div>
					{/if}
				</div>
			{:else if shown === 'sessions'}
				<form method="POST" action="?/signOutEverywhere&section=sessions" class={inner} use:enhance>
					<h2 id="section-heading" class={heading}>Sessions</h2>
					<p class="text-muted">
						Lost a phone or used a shared computer? This signs you out on every device, including
						this one.
					</p>
					<Button type="submit" variant="secondary" class="self-start">Sign out everywhere</Button>
				</form>
			{:else}
				<form
					method="POST"
					action="?/deleteAccount&section=delete"
					class={inner}
					use:enhance={focusResult(true)}
				>
					<h2 id="section-heading" class={heading}>Danger zone</h2>
					<p class="text-muted">
						This deletes your account and everything in it, for good. It can't be undone.
					</p>
					<TextField
						label="Type your username to confirm"
						name="confirmUsername"
						autocomplete="off"
						hint={`Your username is @${data.profile.displayUsername}.`}
						error={deleteErrors.confirmUsername}
					/>
					<Button
						type="submit"
						variant="secondary"
						class="type-fitness self-start border-edge! bg-tint!"
					>
						Delete my account
					</Button>
				</form>
			{/if}
		</section>
	</div>
</div>
