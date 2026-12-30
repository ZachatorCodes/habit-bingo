<script lang="ts">
	import { resolve } from '$app/paths';
	import Button from '#lib/components/ui/Button.svelte';
	import SampleCard from '#lib/components/card/SampleCard.svelte';
	import HabitTile from '#lib/components/ui/HabitTile.svelte';
	import Seo from '#lib/components/ui/Seo.svelte';

	const steps = [
		{
			icon: 'target',
			type: 'fitness',
			title: 'Build your card',
			text: 'Pick habits for a 3×3 or 5×5 card and set your own rewards.'
		},
		{
			icon: 'alarm',
			type: 'health',
			title: 'Check in daily',
			text: 'Earn squares, protect your streaks, and watch the board fill up.'
		},
		{
			icon: 'trophy',
			type: 'learning',
			title: 'Win with friends',
			text: 'Hit bingo, unlock rewards, and climb your group leaderboard.'
		}
	] as const;
</script>

<Seo
	title="Turn your habits into bingo"
	description="Build a monthly bingo card of your habits, check them off every day, and race your friends to a blackout."
	path="/"
/>

<div
	class="mx-auto grid max-w-5xl items-center gap-10 px-4 pt-[calc(3rem+var(--safe-top))] md:grid-cols-2 md:pt-[calc(5rem+var(--safe-top))]"
>
	<div class="text-center md:text-left">
		<h1 class="text-4xl leading-tight font-extrabold tracking-tight md:text-5xl">
			Turn your habits into a game of bingo.
		</h1>
		<p class="mt-4 text-lg text-muted">
			Build a monthly card, check off habits, and race your friends to a blackout.
		</p>
		<div class="mt-8 flex flex-col items-center gap-3 md:items-start">
			<Button href={resolve('/signin')}>Sign in</Button>
			<p class="text-muted">Invite-only beta.</p>
		</div>
	</div>
	<div class="flex justify-center md:justify-end">
		<SampleCard />
	</div>
</div>

<section class="mx-auto mt-16 grid max-w-5xl gap-4 px-4 sm:grid-cols-3">
	{#each steps as step (step.title)}
		<div class="panel p-5">
			<HabitTile icon={step.icon} category={step.type} />
			<h2 class="mt-3 text-lg font-extrabold">{step.title}</h2>
			<p class="mt-1 text-muted">{step.text}</p>
		</div>
	{/each}
</section>
