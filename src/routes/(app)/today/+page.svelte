<script lang="ts">
	import { tick, untrack } from 'svelte';
	import Icon from '#lib/components/ui/Icon.svelte';
	import { enhance } from '$app/forms';
	import {
		afterNavigate,
		goto,
		refreshAll,
		preloadData,
		pushState,
		replaceState
	} from '$app/navigation';
	import HabitSheet from '#lib/components/card/HabitSheet.svelte';
	import Sheet from '#lib/components/ui/Sheet.svelte';
	import { resolve } from '$app/paths';
	import Confetti from 'phosphor-svelte/lib/Confetti';
	import Button from '#lib/components/ui/Button.svelte';
	import CardBoard from '#lib/components/card/CardBoard.svelte';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import FriendDay from '#lib/components/today/FriendDay.svelte';
	import FriendsRow from '#lib/components/today/FriendsRow.svelte';
	import DaySwitcher from '#lib/components/today/DaySwitcher.svelte';
	import Toast from '#lib/components/ui/Toast.svelte';
	import BingoCelebration from '#lib/components/card/BingoCelebration.svelte';
	import { newlyCompleted } from '#lib/game/celebrate.ts';
	import { greeting, todaySummary } from '#lib/game/greeting.ts';
	import type { CardScore, Tier } from '#lib/game/score.ts';
	import TodaySection from '#lib/components/today/TodaySection.svelte';
	import { WEEKDAYS, weekday } from '#lib/game/calendar.ts';
	import { page } from '$app/state';
	import Seo from '#lib/components/ui/Seo.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const message = $derived(form && 'message' in form ? form.message : null);

	// A refused or failed check-in rolls back in its row and is announced here (spec §6).
	let toast = $state<{ id: number; text: string } | null>(null);
	const showError = (text: string) => (toast = { id: (toast?.id ?? 0) + 1, text });

	// BINGO! (spec §4.7): when a log here completes a new line or reward tier. Only gains in this tab
	// celebrate; a page load or a drop never does.
	let celebration = $state<{ lines: number[][]; tiers: Tier[] } | null>(null);
	let lastScore: CardScore | null = null;
	let lastCardId: string | null = null;
	$effect(() => {
		const score = data.card?.score;
		if (!score) return;
		// Switching to last month's days shows another card's score: not a gain.
		if (lastScore && lastCardId === data.card?.id) {
			const gained = newlyCompleted(lastScore, score);
			if (gained.lines.length > 0 || gained.tiers.length > 0) celebration = gained;
		}
		lastScore = score;
		lastCardId = data.card?.id ?? null;
	});

	// Rows, the board and Heads up open the habit pop-up over Today, on the day being viewed, and a face
	// opens that friend's day. The address stays Today's, so a reload stays here; without JavaScript the
	// link opens the pop-up's own page.
	let opening = false;
	let byKeyboard = false;
	async function openSheet(event: MouseEvent, href: string) {
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
			return;
		event.preventDefault();
		if (page.state.sheet || page.state.friend || opening) return;
		opening = true;
		byKeyboard = event.detail === 0;
		if (data.card && data.card.day !== data.card.today && !href.includes('?'))
			href += `?day=${data.card.day}`;
		const result = await preloadData(href).finally(() => (opening = false));
		if (result.type === 'loaded' && result.status === 200) {
			// One or the other, depending on what the link leads to.
			const { sheet, friend } = result.data as App.PageState;
			pushState('', sheet ? { sheet } : { friend });
		} else {
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- href was built with resolve()
			await goto(href);
		}
	}
	let closing = false;
	function closeSheet() {
		if (!(page.state.sheet || page.state.friend) || closing) return;
		closing = true;
		history.back();
	}
	// Once the sheet is gone, show what it changed. If that moved the habit's row, the focus follows it,
	// or goes to the top of the list when the row is folded away. A friend's face may move too.
	async function refreshAfter(id: string) {
		// Not invalidateAll: that would close a pop-up opened in the meantime.
		await refreshAll();
		await tick();
		if (document.activeElement && document.activeElement !== document.body) return;
		const options = { preventScroll: !byKeyboard };
		const link = document.querySelector<HTMLElement>(
			`[data-square="${id}"] a, [data-friend="${id}"]`
		);
		link?.focus(options);
		if (link && document.activeElement === link) return;
		const top =
			document.querySelector<HTMLElement>('[data-today-top]') ?? document.querySelector('h1');
		if (top && !top.hasAttribute('tabindex')) top.tabIndex = -1;
		top?.focus(options);
	}
	let openId: string | null = null;
	$effect(() => {
		const id = page.state.sheet?.id ?? page.state.friend?.userId ?? null;
		closing = false;
		if (openId && !id) void refreshAfter(openId);
		openId = id;
	});
	afterNavigate(() => (closing = false));
	// After a change inside the sheet: reload the sheet itself; Today refreshes when it closes.
	let refreshes = 0;
	async function refreshSheet(href: string) {
		const mine = ++refreshes;
		const sheet = await preloadData(
			`${href}${href.includes('?') ? '&' : '?'}refresh=${Date.now()}`
		);
		// Only the newest refresh counts.
		if (mine !== refreshes || sheet.type !== 'loaded' || sheet.status !== 200) return;
		const fresh = sheet.data.sheet as NonNullable<App.PageState['sheet']>;
		if (page.state.sheet?.id === fresh.id) replaceState('', { sheet: fresh });
		// Closed before its save finished: Today loaded too early, so load it again.
		else await refreshAfter(fresh.id);
	}

	// After a reaction: reload the friend's day, unless it was closed or another one opened meanwhile.
	async function refreshFriend(userId: string): Promise<boolean> {
		const mine = ++refreshes;
		const href = resolve('/(app)/today/friends/[userId]', { userId });
		const result = await preloadData(`${href}?refresh=${Date.now()}`);
		if (mine !== refreshes || page.state.friend?.userId !== userId) return true;
		if (result.type === 'loaded' && result.status === 200) {
			replaceState('', { friend: result.data.friend as App.PageState['friend'] });
			return true;
		}
		if (result.status === 404) {
			// They no longer share a group; closing loads Today again, without them.
			closeSheet();
			return true;
		}
		return false;
	}

	// With nothing due, More opens itself, so a new card never looks empty. It never closes by itself.
	const nothingDue = $derived(
		!!data.card &&
			data.card.day === data.card.today &&
			data.card.sections.doToday.length + data.card.sections.dueSoon.length === 0
	);
	let moreOpen = $state(untrack(() => nothingDue));
	$effect(() => {
		if (nothingDue) moreOpen = true;
	});

	/** The section that is always shown: today's list, or everything still short on an earlier day. */
	const first = $derived(data.card?.day === data.card?.today ? 'doToday' : 'notFinished');
	const HEADINGS = {
		doToday: 'Do today',
		dueSoon: 'Due soon',
		more: 'More you can do',
		notFinished: 'Not finished',
		done: 'Done',
		slip: 'Log a slip'
	};
	// Screen readers hear where a habit went; another day or card is a new list, not a move.
	let moves = $state('');
	let last: { list: string; at: Record<string, string> } | null = null;
	$effect(() => {
		if (!data.card) return;
		const list = `${data.card.id} ${data.card.day}`;
		const at: Record<string, string> = {};
		const moved: string[] = [];
		for (const [key, rows] of Object.entries(data.card.sections)) {
			const heading = HEADINGS[key as keyof typeof HEADINGS];
			for (const { squareId, name } of rows) {
				at[squareId] = heading;
				if (last?.list === list && last.at[squareId] !== heading)
					moved.push(`${name} moved to ${heading}`);
			}
		}
		if (moved.length > 0 || last?.list !== list) moves = moved.join('. ');
		last = { list, at };
	});

	/** What every row on the page needs. */
	const shared = $derived({
		day: data.card?.day ?? '',
		keep: data.keep,
		onerror: showError,
		onopen: openSheet
	});
	/** One outlined line: the recap notice and Heads up. */
	const line = 'rounded-row border-2 border-ink bg-surface text-sm font-bold';
	const lineLink =
		'flex min-h-11 items-center gap-2.5 rounded-row px-3.5 py-2.5 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink';
</script>

<Seo
	title="Today"
	description="Your Habit Bingo card and check-ins."
	path={page.url.pathname}
	noindex
/>

{#snippet nudgeLink(nudge: NonNullable<typeof data.headsUp>[number], first: boolean, more: boolean)}
	<!-- eslint-disable svelte/no-navigation-without-resolve -- resolve() can't carry the ?day= query -->
	<a
		href={nudge.to.kind === 'sheet'
			? resolve('/(app)/card/squares/[id]', { id: nudge.to.squareId })
			: nudge.to.kind === 'day'
				? `${resolve('/(app)/today')}?day=${nudge.to.date}`
				: nudge.to.kind === 'next'
					? resolve('/(app)/card/next')
					: resolve('/(app)/card')}
		onclick={(event) => {
			if (nudge.to.kind === 'sheet')
				void openSheet(event, event.currentTarget.getAttribute('href')!);
		}}
		data-sveltekit-preload-data={nudge.to.kind === 'next' ? 'off' : undefined}
		class={[lineLink, more && 'pr-24']}
	>
		{#if first}<Icon name="alarm" size={20} class="shrink-0" />{/if}
		<span class="min-w-0 flex-1">{nudge.text}</span>
		{#if !more}<Icon name="caret-right" class="shrink-0" />{/if}
	</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
{/snippet}

{#snippet headsUp(cls: string)}
	{#if data.headsUp?.length}
		<section aria-label="Heads up" class={[line, 'relative', cls]}>
			{@render nudgeLink(data.headsUp[0], true, data.headsUp.length > 1)}
			{#if data.headsUp.length > 1}
				<details>
					<summary
						class="absolute top-0 right-0 flex min-h-11 cursor-pointer list-none items-center rounded-row px-3.5 underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink [&::-webkit-details-marker]:hidden"
					>
						{data.headsUp.length - 1} more
					</summary>
					<ul class="divide-y divide-line border-t border-line">
						{#each data.headsUp.slice(1) as nudge (nudge.text)}
							<li>{@render nudgeLink(nudge, false, false)}</li>
						{/each}
					</ul>
				</details>
			{/if}
		</section>
	{/if}
{/snippet}

<div class="lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-9">
	<div class="max-w-2xl lg:max-w-none">
		<PageHeader
			title={data.name ? `${greeting(data.hour)}, ${data.name}` : greeting(data.hour)}
			summary={data.left === null ? 'No card yet' : todaySummary(data.left)}
		/>
		<div class="flex flex-col gap-5">
			{#if data.recap}
				<div class={['flex items-center', line]}>
					<a
						href={resolve('/(app)/me/history/[month]', { month: data.recap.month })}
						data-sveltekit-preload-data="off"
						class={[lineLink, 'min-w-0 flex-1']}
					>
						<Confetti weight="duotone" size={20} class="shrink-0" aria-hidden="true" />Your {data
							.recap.monthName} recap is ready
					</a>
					<form
						method="POST"
						action="?/dismissRecap{data.keep}"
						use:enhance={() =>
							async ({ result, update }) => {
								if (result.type === 'redirect') await refreshAll();
								else await update();
							}}
					>
						<input type="hidden" name="month" value={data.recap.month} />
						<button
							type="submit"
							class="min-h-11 rounded-row px-3.5 underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
						>
							Dismiss
						</button>
					</form>
				</div>
			{/if}
			{#if data.buildCard}
				<div class="flex flex-col items-center gap-4 py-8 text-center lg:hidden">
					<p class="text-muted">Build this month's card to start checking in.</p>
					<Button href={resolve('/(app)/card/build')}>Build one</Button>
				</div>
			{/if}
			{#if data.card}
				{@const { day, days, today, sections } = data.card}
				<DaySwitcher {days} selected={day} {today} />
				{@render headsUp('lg:hidden')}
				{#if message}
					<p role="alert" class="type-fitness rounded-2xl bg-tint px-4 py-3 font-bold text-ink">
						<Icon name="warning" />
						{message}
					</p>
				{/if}

				{#if sections[first].length > 0}
					<TodaySection
						id={first}
						heading={HEADINGS[first]}
						rows={sections[first]}
						top
						{...shared}
					/>
				{:else}
					<p
						data-today-top
						tabindex="-1"
						class="type-home rounded-2xl bg-tint px-4 py-3 font-bold text-ink"
					>
						{day === today ? todaySummary(0) : `All done on ${WEEKDAYS[weekday(day)]}`}
					</p>
				{/if}
				<TodaySection id="dueSoon" heading={HEADINGS.dueSoon} rows={sections.dueSoon} {...shared} />
				<FriendsRow friends={data.friends} onopen={openSheet} />
				<div class="flex flex-col">
					<TodaySection
						id="more"
						heading={HEADINGS.more}
						rows={sections.more}
						folded
						bind:open={moreOpen}
						{...shared}
					/>
					<TodaySection id="done" heading={HEADINGS.done} rows={sections.done} folded {...shared} />
					<TodaySection id="slip" heading={HEADINGS.slip} rows={sections.slip} folded {...shared} />
				</div>
			{:else}
				<FriendsRow friends={data.friends} onopen={openSheet} />
			{/if}
		</div>
	</div>
	<!-- The card beside the list on wide screens (spec §3). -->
	<section aria-label="Your card" class="hidden self-start pt-8 lg:sticky lg:top-0 lg:block">
		{@render headsUp('mb-4')}
		{#if data.board}
			<CardBoard size={data.board.size} squares={data.board.squares} onopen={openSheet} />
			<div class="mt-3 flex justify-end">
				<a
					href={resolve('/(app)/card')}
					class="inline-flex min-h-11 items-center font-bold text-ink underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
				>
					See your {data.monthName} card
				</a>
			</div>
		{/if}
		{#if data.buildCard}
			<div class="flex flex-col items-center gap-4 py-8 text-center">
				<p class="text-muted">Build this month's card to start checking in.</p>
				<Button href={resolve('/(app)/card/build')}>Build one</Button>
			</div>
		{/if}
	</section>
</div>

<!-- No role="status": the toast owns that one. -->
<div data-moves aria-live="polite" class="sr-only">{moves}</div>
<Toast message={toast} />

{#if page.state.sheet}
	<Sheet title={page.state.sheet.name} onclose={closeSheet}>
		<HabitSheet data={page.state.sheet} onnavigate={refreshSheet} />
	</Sheet>
{/if}

{#if page.state.friend}
	{@const friend = page.state.friend}
	<Sheet title={friend.name} onclose={closeSheet}>
		<FriendDay day={friend} onrefresh={() => refreshFriend(friend.userId)} />
	</Sheet>
{/if}

{#if celebration && data.card}
	<!-- A new gain remounts it, so each celebration runs from the start. -->
	{#key celebration}
		<BingoCelebration
			lines={celebration.lines}
			tiers={celebration.tiers}
			rewards={data.card.rewards}
			sixtyThreshold={data.card.sixtyThreshold}
			ondone={() => (celebration = null)}
		/>
	{/key}
{/if}
