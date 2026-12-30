<script lang="ts">
	import { tick } from 'svelte';
	import { applyAction, type ActionResult } from '$app/forms';
	import { resolve } from '$app/paths';
	import FeedItem from '#lib/components/groups/FeedItem.svelte';
	import Notice from '#lib/components/ui/Notice.svelte';
	import type { FriendDay } from '#lib/game/types.ts';

	type Props = {
		day: FriendDay;
		/** Shows the friend's name as the page heading (a dialog already has it as its title). */
		titled?: boolean;
		/** Why the last reaction was refused, when the page was loaded without JavaScript. */
		message?: string;
		/** Loads the day again after a reaction; false when that failed and the old one still shows. */
		onrefresh: () => Promise<boolean>;
	};
	let { day, titled = false, message = '', onrefresh }: Props = $props();

	let root = $state<HTMLElement | null>(null);
	/** What the last reaction here ran into; undefined until there is one. */
	let problem = $state<string>();
	const shown = $derived(problem ?? message);

	async function reacted(result: ActionResult) {
		// Signed out meanwhile: go to sign in, as every other form does.
		if (result.type === 'redirect') return applyAction(result);
		problem =
			result.type === 'failure'
				? String(result.data?.message)
				: result.type === 'error'
					? 'Not saved. Check your connection and try again.'
					: '';
		if (result.type !== 'error' && !(await onrefresh()) && !problem)
			problem = 'Your reaction was saved, but this page could not update.';
		await tick();
		if (problem) root?.querySelector<HTMLElement>('[role="alert"]')?.focus();
	}
</script>

<div bind:this={root} class="flex flex-col gap-3 pt-2">
	{#if titled}<h1 class="text-xl leading-tight font-extrabold wrap-anywhere">{day.name}</h1>{/if}
	{#if shown}<Notice tone="error">{shown}</Notice>{/if}
	{#if day.items.length > 0}
		<ul class="flex flex-col gap-2">
			{#each day.items as item (item.id)}
				<FeedItem
					{item}
					groupId={day.groupId}
					now={day.now}
					action="{resolve('/(app)/today/friends/[userId]', { userId: day.userId })}?/react"
					onreact={reacted}
				/>
			{/each}
		</ul>
	{:else}
		<p class="text-muted">Nothing to show today.</p>
	{/if}
	<a
		href={resolve('/(app)/groups/[id]/members/[userId]', { id: day.groupId, userId: day.userId })}
		class="inline-flex min-h-11 items-center self-start font-bold underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
	>
		See their card
	</a>
</div>
