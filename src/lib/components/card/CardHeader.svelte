<script lang="ts">
	import type { Snippet } from 'svelte';
	import { CARD_SIZES, type CardSize } from '#lib/game/card-layout.ts';
	import {
		rewardStatus,
		squaresToLine,
		type CardScore,
		type RewardStatus,
		type Tier
	} from '#lib/game/score.ts';
	import type { SquareState } from '#lib/game/square-state.ts';
	import type { Rewards } from '#lib/game/types.ts';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import Icon from '#lib/components/ui/Icon.svelte';

	type Props = {
		monthName: string;
		daysLeft: number;
		score: CardScore;
		size: CardSize;
		rewards: Rewards;
		/** Every square's state in board order, for the line status. */
		states: SquareState[];
		/** Whether each square counts now, in board order. */
		counting: boolean[];
		/** The board and anything that belongs above it. */
		children?: Snippet;
		/** After the rewards. */
		footer?: Snippet;
	};

	let { monthName, daysLeft, score, size, rewards, states, counting, children, footer }: Props =
		$props();

	const tiers = $derived<{ tier: Tier; icon: string; label: string; reward: string }[]>([
		{ tier: 'bingo', icon: 'gift', label: 'Bingo', reward: rewards.bingo },
		{
			tier: 'sixtyPercent',
			icon: 'trophy',
			label: `${CARD_SIZES[size].sixtyThreshold} squares`,
			reward: rewards.sixty
		},
		{ tier: 'blackout', icon: 'crown', label: 'Blackout', reward: rewards.blackout }
	]);
	// On track: counts now, or a protected / at-risk habit that counts at month end if kept up.
	const onTrack = $derived(
		states.map((state, i) => counting[i] || state === 'held' || state === 'atRisk')
	);
	const toLine = $derived(squaresToLine(size, states, onTrack));
	const lineText = $derived(
		squaresToLine(size, states, counting) === 0
			? 'Bingo!'
			: toLine === null
				? 'no lines left this month'
				: toLine === 0
					? 'on track for a bingo'
					: `${toLine} ${toLine === 1 ? 'square' : 'squares'} from a line`
	);
	const rows = $derived(
		tiers.map((row) => ({
			...row,
			status: rewardStatus(row.tier, size, states, onTrack, score.tiers)
		}))
	);
	const statusText = (status: RewardStatus, tier: Tier) =>
		status.kind === 'reached'
			? 'Reached'
			: status.kind === 'onTrack'
				? 'On track'
				: status.kind === 'missed'
					? 'Not this month'
					: tier === 'bingo'
						? `${status.count} ${status.count === 1 ? 'square' : 'squares'} away`
						: `${status.count} to go`;
</script>

<!-- One centered column as wide as the board; from 1024px the title and rewards sit beside it. -->
<div
	class={[
		'mx-auto lg:mx-0 lg:grid lg:max-w-none lg:grid-rows-[auto_1fr] lg:gap-x-10',
		size === 5
			? 'max-w-[640px] lg:grid-cols-[minmax(0,640px)_minmax(240px,1fr)]'
			: 'max-w-[528px] lg:grid-cols-[minmax(0,528px)_minmax(240px,1fr)]'
	]}
>
	<div class="lg:col-start-2 lg:row-start-1">
		<PageHeader
			title="{monthName} Bingo"
			summary="{daysLeft} {daysLeft === 1 ? 'day' : 'days'} left, {lineText}"
		/>
	</div>

	<div class="flex flex-col gap-4 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:pt-8">
		{@render children?.()}
	</div>

	<div class="mt-5 lg:col-start-2 lg:row-start-2 lg:mt-3">
		<div class="flex items-baseline justify-between gap-3">
			<h2 class="text-[15px] font-extrabold">Rewards</h2>
			<p class="text-[13px] text-muted">{score.percent}% complete</p>
		</div>
		<ul aria-label="Rewards" class="flex flex-col divide-y divide-line">
			{#each rows as { tier, icon, label, reward, status } (tier)}
				<li class="flex items-center gap-3 py-2.5">
					<Icon name={icon} size={24} class="shrink-0" />
					<div class="min-w-0 flex-1">
						<p class="text-[15px] leading-tight font-bold wrap-anywhere">{reward}</p>
						<p class="mt-0.5 text-[13px] leading-tight text-muted">{label}</p>
					</div>
					<p class="flex shrink-0 items-center gap-1 text-[13px] font-bold">
						{#if status.kind === 'reached'}<Icon name="check-circle" size={18} />{/if}
						{statusText(status, tier)}
					</p>
				</li>
			{/each}
		</ul>
		{@render footer?.()}
	</div>
</div>
