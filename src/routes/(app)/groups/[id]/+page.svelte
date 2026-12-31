<script lang="ts">
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/ui/Avatar.svelte';
	import ConfirmAction from '#lib/components/ui/ConfirmAction.svelte';
	import CopyField from '#lib/components/ui/CopyField.svelte';
	import FeedItem from '#lib/components/groups/FeedItem.svelte';
	import TeamGoal from '#lib/components/groups/TeamGoal.svelte';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import Icon from '#lib/components/ui/Icon.svelte';
	import Notice from '#lib/components/ui/Notice.svelte';
	import Seo from '#lib/components/ui/Seo.svelte';
	import { avatarType } from '#lib/game/icons.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const page = $derived(resolve('/(app)/groups/[id]', { id: data.group.id }));
	const focus = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink';
	const tabs = $derived([
		{ id: 'feed', label: 'Feed', href: page },
		{ id: 'leaderboard', label: 'Leaderboard', href: `${page}?tab=leaderboard` },
		{ id: 'members', label: 'Members', href: `${page}?tab=members` }
	]);
	const heading = 'hidden text-[15px] font-extrabold lg:block';
	const leaveText = $derived(
		!data.isOwner
			? 'You can rejoin with the invite link.'
			: data.nextOwner
				? `Ownership passes to @${data.nextOwner}.`
				: 'This deletes the group.'
	);
</script>

<Seo title={data.group.name} description="A Habit Bingo group." path={page} noindex />

<PageHeader
	title={data.group.name}
	summary={`${data.members.length} ${data.members.length === 1 ? 'member' : 'members'}`}
>
	{#snippet aside()}
		<div class="flex shrink-0 pr-1">
			{#each data.members.slice(0, 4) as member (member.userId)}
				<Avatar
					icon={member.avatarIcon}
					photo={member.photo}
					size={36}
					class="-mr-1 ring-2 ring-page"
				/>
			{/each}
		</div>
	{/snippet}
</PageHeader>

<div class="flex flex-col gap-4">
	{#if data.updated}
		<Notice tone="success">Group updated.</Notice>
	{/if}

	{#if data.goal}
		<TeamGoal goal={data.goal} />
	{/if}

	<!-- eslint-disable svelte/no-navigation-without-resolve -- resolve() cannot carry the query string -->
	<nav aria-label="Group" class="flex rounded-full bg-line p-1 lg:hidden">
		{#each tabs as tab (tab.id)}
			<a
				href={tab.href}
				aria-current={data.tab === tab.id ? 'page' : undefined}
				class={[
					'flex min-h-11 flex-1 items-center justify-center rounded-full px-2 text-sm font-bold',
					focus,
					data.tab === tab.id && 'bg-surface'
				]}
			>
				{tab.label}
			</a>
		{/each}
	</nav>

	<div
		class="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-9"
	>
		<section
			aria-label="Feed"
			class="flex-col gap-3 {data.tab === 'feed' ? 'flex' : 'hidden lg:flex'}"
		>
			{#if data.feed.items.length === 0}
				<p class="text-muted">Nothing yet. Highlights show up here as your group checks in.</p>
			{:else}
				<ul class="flex flex-col gap-2">
					{#each data.feed.items as item (item.id)}
						<FeedItem {item} groupId={data.group.id} now={data.now} />
					{/each}
				</ul>
			{/if}
			{#if data.feed.olderCursor}
				<a
					href={`${page}?before=${encodeURIComponent(data.feed.olderCursor)}`}
					class={[
						'inline-flex min-h-11 items-center self-start rounded-full border border-control bg-surface px-4 font-extrabold',
						focus
					]}
				>
					Show older
				</a>
			{/if}
		</section>
		<div class="contents lg:flex lg:flex-col lg:gap-8">
			<section
				aria-label="Leaderboard"
				class="flex-col gap-2 {data.tab === 'leaderboard' ? 'flex' : 'hidden lg:flex'}"
			>
				<h2 class={heading}>Leaderboard</h2>
				<ol class="flex flex-col gap-2">
					{#each data.leaderboard.rows as row (row.userId)}
						<li>
							<a
								href={resolve('/(app)/groups/[id]/members/[userId]', {
									id: data.group.id,
									userId: row.userId
								})}
								class="type-{avatarType(
									row.avatarIcon
								)} relative flex min-h-15 items-center gap-3 overflow-hidden rounded-tile bg-tint px-3.5 {focus}"
							>
								<span
									aria-hidden="true"
									data-fill={row.percent ?? 0}
									class={[
										'absolute inset-y-0 left-0 bg-fill',
										row.percent && row.percent < 100 && 'border-r-2 border-edge'
									]}
									style:width="{row.percent ?? 0}%"
								></span>
								{#if row.isViewer}
									<span aria-hidden="true" class="absolute inset-0 rounded-tile border-2 border-ink"
									></span>
								{/if}
								<span class="relative w-4 text-center font-extrabold tabular-nums">
									{row.rank ?? ''}
								</span>
								{#if row.photo}
									<Avatar icon={row.avatarIcon} photo={row.photo} size={28} />
								{:else}
									<Icon name={row.avatarIcon} size={28} class="relative shrink-0" />
								{/if}
								<span class="relative flex min-w-0 flex-1 gap-1 font-bold">
									<span class="truncate">@{row.displayUsername}</span>
									{#if row.isViewer}<span class="shrink-0">(you)</span>{/if}
								</span>
								<span class="relative shrink-0 text-sm font-bold tabular-nums">
									{#if row.percent === null}
										No card yet
									{:else}
										{row.percent}%, {row.lines}
										{row.lines === 1 ? 'line' : 'lines'}
									{/if}
								</span>
							</a>
						</li>
					{/each}
				</ol>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			</section>
			<section
				aria-label="Members"
				class="flex-col gap-2 {data.tab === 'members' ? 'flex' : 'hidden lg:flex'}"
			>
				<h2 class={heading}>Members</h2>
				<ul class="flex flex-col gap-2">
					{#each data.members as member (member.userId)}
						<li class="flex min-h-15 items-center gap-3 panel px-3.5 py-2">
							<Avatar icon={member.avatarIcon} photo={member.photo} />
							<span class="min-w-0 flex-1 truncate font-bold">@{member.displayUsername}</span>
							{#if member.role === 'owner'}
								<span class="rounded-full bg-page px-2.5 py-1 text-xs font-bold"> Owner </span>
							{:else if data.isOwner}
								<ConfirmAction
									action="?/remove"
									label="Remove"
									ariaLabel={`Remove @${member.displayUsername}`}
									title={`Remove @${member.displayUsername}?`}
									text="They lose access to this group. They can rejoin with the invite link."
									confirm="Remove"
									fields={{ userId: member.userId }}
								/>
							{/if}
						</li>
					{/each}
				</ul>
				<div class="mt-3 flex flex-col gap-4">
					{#if data.inviteLink}
						<CopyField label="Invite link" value={data.inviteLink} copyLabel="Copy invite link" />
					{:else}
						<p class="text-muted">No invite link.</p>
					{/if}
					<div class="flex flex-wrap gap-3">
						{#if data.isOwner}
							<a
								href={resolve('/(app)/groups/[id]/edit', { id: data.group.id })}
								class="inline-flex min-h-11 items-center rounded-full border border-control bg-surface px-3 py-1.5 font-bold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
							>
								Edit group
							</a>
							<ConfirmAction
								action="?/reset"
								label="Reset link"
								title="Reset the invite link?"
								text="The current link stops working and a new one is made."
								confirm="Reset link"
							/>
						{/if}
						<ConfirmAction
							action="?/leave"
							label="Leave group"
							title={`Leave ${data.group.name}?`}
							text={leaveText}
							confirm="Leave group"
						/>
					</div>
				</div>
			</section>
		</div>
	</div>
</div>
