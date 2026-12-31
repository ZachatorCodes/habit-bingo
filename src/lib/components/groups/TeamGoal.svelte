<script lang="ts">
	import HabitTile from '#lib/components/ui/HabitTile.svelte';
	import { daysInMonth, monthName } from '#lib/game/calendar.ts';
	import type { TeamGoal } from '#lib/game/types.ts';

	let { goal }: { goal: TeamGoal } = $props();

	const month = $derived(monthName(goal.month));
	const percent = $derived(Math.min(Math.round((goal.total / goal.goal) * 100), 100));
</script>

{#if goal.reached}
	<section aria-labelledby="team-goal" class="type-learning panel border-edge bg-tint p-4">
		<div class="flex items-center gap-3">
			<HabitTile icon="trophy" category="learning" size={44} />
			<div class="min-w-0">
				<h2 id="team-goal" class="text-base font-extrabold">You did it together</h2>
				<p class="text-sm font-bold tabular-nums">{goal.total} check-ins, goal {goal.goal}</p>
			</div>
		</div>
		<p class="mt-3 text-sm">
			You added {goal.yours}. Every check-in still counts until {month}
			{daysInMonth(goal.month)}.
		</p>
	</section>
{:else}
	<section aria-labelledby="team-goal" class="type-home panel p-4">
		<div class="flex flex-wrap items-baseline justify-between gap-x-3">
			<h2 id="team-goal" class="text-base font-extrabold">{month} together</h2>
			<p class="text-sm text-muted">
				{goal.daysLeft === 1 ? 'Last day' : `${goal.daysLeft} days left`}
			</p>
		</div>
		<div
			aria-hidden="true"
			data-bar
			class="my-2.5 h-4 overflow-hidden rounded-full border border-edge bg-tint"
		>
			<div data-fill={percent} class="h-full bg-fill" style:width="{percent}%"></div>
		</div>
		<div class="flex flex-wrap justify-between gap-x-3 text-sm tabular-nums">
			<p class="font-bold">{goal.total} of {goal.goal} check-ins</p>
			<p class="text-muted">You added {goal.yours}</p>
		</div>
	</section>
{/if}
