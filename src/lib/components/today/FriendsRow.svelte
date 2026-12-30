<script lang="ts">
	import Check from 'phosphor-svelte/lib/Check';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/ui/Avatar.svelte';
	import type { FriendFace } from '#lib/game/types.ts';

	type Props = {
		friends: FriendFace[];
		/** Opens a friend's day over the page; without JavaScript the link opens its own page. */
		onopen: (event: MouseEvent, href: string) => void;
	};
	let { friends, onopen }: Props = $props();

	const dayOf = (friend: FriendFace) =>
		resolve('/(app)/today/friends/[userId]', { userId: friend.userId });

	const SHOWN = 10;
	const grid = 'grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-x-1 gap-y-2';
</script>

{#snippet faces(list: FriendFace[])}
	{#each list as friend (friend.userId)}
		<li class="min-w-0">
			<!-- The label adds only that someone logged; nothing is said of those who haven't (M18). -->
			<a
				href={dayOf(friend)}
				data-friend={friend.userId}
				aria-label={friend.logged ? `${friend.name}, logged today` : friend.name}
				onclick={(event) => onopen(event, dayOf(friend))}
				class="flex min-h-11 flex-col items-center gap-1 rounded-row py-1 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
			>
				<span class="relative">
					<Avatar icon={friend.avatarIcon} photo={friend.photo} size={44} />
					{#if friend.logged}
						<span
							data-logged
							class="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full bg-ink text-surface ring-2 ring-surface"
						>
							<Check size={12} weight="bold" aria-hidden="true" />
						</span>
					{/if}
				</span>
				<span class="w-full truncate text-center text-xs">{friend.name}</span>
			</a>
		</li>
	{/each}
{/snippet}

{#if friends.length > 0}
	<section aria-labelledby="friends-today">
		<h2 id="friends-today" class="mb-2 text-[15px] font-extrabold">Friends today</h2>
		<div class="panel p-3">
			<ul class={grid}>
				{@render faces(friends.slice(0, SHOWN))}
			</ul>
			{#if friends.length > SHOWN}
				<details class="group">
					<summary
						class="mt-1 flex min-h-11 cursor-pointer list-none items-center justify-center rounded-row text-sm font-bold underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink [&::-webkit-details-marker]:hidden"
					>
						<span class="group-open:hidden">Show all {friends.length}</span>
						<span class="hidden group-open:inline">Show fewer</span>
					</summary>
					<ul class={grid}>
						{@render faces(friends.slice(SHOWN))}
					</ul>
				</details>
			{/if}
		</div>
	</section>
{/if}
