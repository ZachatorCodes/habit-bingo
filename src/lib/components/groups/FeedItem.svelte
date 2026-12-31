<script lang="ts">
	import { enhance, type ActionResult } from '$app/forms';
	import { resolve } from '$app/paths';
	import { tick } from 'svelte';
	import Avatar from '#lib/components/ui/Avatar.svelte';
	import HabitTile from '#lib/components/ui/HabitTile.svelte';
	import Icon from '#lib/components/ui/Icon.svelte';
	import type { CategoryId } from '#lib/game/categories.ts';
	import { monthName } from '#lib/game/calendar.ts';
	import { REACTIONS, type ReactionIcon } from '#lib/game/feed.ts';
	import type { FeedItem } from '#lib/game/types.ts';

	type Props = {
		item: FeedItem;
		groupId: string;
		now: Date;
		/** Where reactions are sent; the page's own `react` unless told otherwise. */
		action?: string;
		/** Handles a finished reaction in place of the form's usual update. */
		onreact?: (result: ActionResult) => Promise<void>;
	};
	let { item, groupId, now, action: reactAction = '?/react', onreact }: Props = $props();

	// Optimistic choice while the POST is in flight; undefined means "use the server's".
	let pending = $state<ReactionIcon | null | undefined>();
	const mine = $derived(pending === undefined ? item.mine : pending);
	const count = (icon: ReactionIcon) =>
		item.reactions[icon] - (item.mine === icon ? 1 : 0) + (mine === icon ? 1 : 0);

	/** Who posted: a person, or the group itself. */
	const by = $derived(
		item.author ? `@${item.author.displayUsername ?? 'Someone'}` : (item.group?.name ?? '')
	);
	const shortDay = new Intl.DateTimeFormat('en-US', {
		weekday: 'short',
		month: 'short',
		day: 'numeric',
		timeZone: 'UTC'
	});
	/** What happened, after the person's name in the small line. */
	const action = $derived.by(() => {
		const p = item.payload;
		if (item.type === 'squareComplete') return ' completed';
		if (item.type !== 'checkIn') return '';
		const times = Number(p.count) > 1 ? ` ×${p.count}` : '';
		const day = p.backfilled ? ` for ${shortDay.format(new Date(`${p.date}T00:00:00Z`))}` : '';
		return ` logged${times}${day}`;
	});
	const post = $derived.by((): { title: string; icon: string; category: CategoryId | null } => {
		const p = item.payload;
		const news = (title: string, icon: string) => ({ title, icon, category: 'learning' as const });
		if (item.type === 'bingo') return news('Bingo!', 'confetti');
		if (item.type === 'sixtyPercent')
			return news(p.squares ? `${p.squares} squares` : 'Middle reward', 'trophy');
		if (item.type === 'blackout') return news('Blackout!', 'crown');
		if (item.type === 'teamGoal')
			return news(`Reached ${monthName(String(p.month))}'s goal together`, 'trophy');
		if (item.type === 'cardStarted')
			return news(`Started their ${monthName(String(p.month))} card`, 'grid-nine');
		return p.private
			? { title: 'Private habit', icon: 'lock', category: null }
			: { title: String(p.name), icon: String(p.icon), category: item.category };
	});

	const total = $derived(REACTIONS.reduce((sum, icon) => sum + count(icon), 0));
	/** The one or two most used; ties keep the order of the six. */
	const top = $derived(
		REACTIONS.filter((icon) => count(icon) > 0)
			.toSorted((a, b) => count(b) - count(a))
			.slice(0, 2)
	);
	const reactLabel = $derived(
		total === 0
			? 'Add a reaction'
			: `${total} ${total === 1 ? 'reaction' : 'reactions'}, ${mine ? 'you reacted' : 'add yours'}`
	);
	/** Null once the post, or the pop-up around it, has gone. */
	let details = $state<HTMLDetailsElement | null>(null);

	const ago = $derived.by(() => {
		const s = (now.getTime() - new Date(item.createdAt).getTime()) / 1000;
		if (s < 60) return 'just now';
		if (s < 3600) return `${Math.floor(s / 60)}m`;
		if (s < 86400) return `${Math.floor(s / 3600)}h`;
		if (s < 86400 * 7) return `${Math.floor(s / 86400)}d`;
		return new Date(item.createdAt).toLocaleDateString('en-US', {
			month: 'short',
			day: 'numeric',
			timeZone: 'UTC'
		});
	});
</script>

{#snippet body()}
	<span class="relative">
		<HabitTile icon={post.icon} category={post.category} />
		<span class="absolute -right-2 -bottom-1">
			<Avatar
				icon={item.author?.avatarIcon ?? item.group?.icon ?? 'sparkle'}
				photo={item.author?.photo ?? null}
				size={26}
				class="ring-2 ring-surface"
			/>
		</span>
	</span>
	<span class="min-w-0 flex-1">
		<span class="block text-base leading-tight font-bold wrap-anywhere">{post.title}</span>
		<span class="mt-0.5 block text-[13px] leading-snug wrap-anywhere text-muted">
			{by}{action} ·
			<time datetime={new Date(item.createdAt).toISOString()}>{ago}</time>
		</span>
	</span>
{/snippet}

<li class="group/post panel p-3">
	<div class="flex items-center gap-3">
		{#if item.author}
			<a
				href={resolve('/(app)/groups/[id]/members/[userId]', {
					id: groupId,
					userId: item.author.userId
				})}
				class="flex min-w-0 flex-1 items-center gap-4 rounded-row focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
			>
				{@render body()}
			</a>
		{:else}
			<div class="flex min-w-0 flex-1 items-center gap-4">{@render body()}</div>
		{/if}
		<!-- The six reactions sit below the row, so the row itself never moves; :has() shows them. -->
		<details bind:this={details} class="shrink-0">
			<summary
				aria-label={reactLabel}
				class={[
					'flex min-h-11 min-w-11 cursor-pointer list-none items-center justify-center gap-1.5 rounded-full border bg-surface px-3 text-sm font-bold tabular-nums focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink [&::-webkit-details-marker]:hidden',
					mine ? 'border-ink ring-1 ring-ink' : 'border-control'
				]}
			>
				{#each top as icon (icon)}
					<span data-reaction={icon}><Icon name={icon} size={20} /></span>
				{:else}
					<Icon name="smiley" size={20} />
				{/each}
				{#if total > 0}{total}{/if}
			</summary>
		</details>
	</div>
	<div class="mt-3 hidden flex-wrap gap-1 group-has-[details[open]]/post:flex">
		{#each REACTIONS as icon (icon)}
			{@const n = count(icon)}
			<form
				method="POST"
				action={reactAction}
				use:enhance={() => {
					pending = mine === icon ? null : icon;
					if (details) details.open = false;
					details?.querySelector('summary')?.focus();
					return async ({ result, update }) => {
						if (onreact) await onreact(result);
						else await update({ reset: false });
						pending = undefined;
						// A finished save resets focus to the page; give it back, unless it has moved on.
						await tick();
						if (document.activeElement === document.body)
							details?.querySelector('summary')?.focus();
					};
				}}
			>
				<input type="hidden" name="eventId" value={item.id} />
				<input type="hidden" name="icon" value={icon} />
				<button
					type="submit"
					aria-label={`React with ${icon.replace('-', ' ')}, ${n}${mine === icon ? ', you reacted' : ''}`}
					class={[
						'inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full border bg-surface px-2.5 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink',
						mine === icon ? 'border-ink ring-1 ring-ink' : 'border-control'
					]}
				>
					<Icon name={icon} size={20} />{#if n > 0}<span class="text-sm font-bold tabular-nums">
							{n}
						</span>{/if}
				</button>
			</form>
		{/each}
	</div>
</li>
