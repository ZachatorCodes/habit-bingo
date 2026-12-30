<script lang="ts">
	import { untrack } from 'svelte';
	import Icon from '#lib/components/ui/Icon.svelte';
	import StateBadge from '#lib/components/ui/StateBadge.svelte';
	import type { CategoryId } from '#lib/game/categories.ts';
	import { squareLabel, type SquareState } from '#lib/game/square-state.ts';

	type Props = {
		icon: string;
		label: string;
		state: SquareState;
		/** 0..1, how full the square is. */
		progress?: number;
		/** The habit's type, which colors the square; none for the center and private habits. */
		category?: CategoryId;
	};

	let { icon, label, state: sq, progress = 0, category }: Props = $props();

	const percent = $derived(
		sq === 'complete' ? 100 : Math.round(Math.min(Math.max(progress, 0), 1) * 100)
	);
	/** The center once next month's card is built. */
	const ready = $derived(sq === 'complete' && icon === 'rocket' && !category);
	const habit = $derived(sq !== 'free' && sq !== 'buildNext' && !ready);

	// Soft pop when a square becomes complete, not on first render.
	let popped = $state(false);
	let previous = untrack(() => sq);
	$effect(() => {
		if (sq === 'complete' && previous !== 'complete') popped = true;
		previous = sq;
	});
</script>

<!-- A size container: icon, name and badge follow the square's own width, wherever it is shown. -->
<div
	role="img"
	aria-label={squareLabel(label, sq, progress)}
	data-state={sq}
	onanimationend={() => (popped = false)}
	class={[
		'@container relative aspect-square overflow-hidden rounded-square',
		habit ? `type-${sq === 'lost' ? 'other' : (category ?? 'other')} bg-tint text-ink` : '',
		(sq === 'free' || ready) && 'bg-ink text-white',
		sq === 'buildNext' && 'border-2 border-dashed border-ink bg-surface text-ink',
		sq === 'held' && 'border-3 border-edge',
		sq === 'atRisk' && 'border-3 border-dashed border-edge',
		sq === 'lost' && 'border-2 border-fill',
		popped && 'pop'
	]}
>
	{#if habit}
		<div
			data-fill={percent}
			class="absolute inset-x-0 bottom-0 bg-fill duration-400 motion-safe:transition-[height]"
			style:height="{percent}%"
		>
			{#if percent > 0 && percent < 100}
				<span data-mark class="absolute top-0 left-0 h-[3px] w-1/5 bg-edge"></span>
				<span data-mark class="absolute top-0 right-0 h-[3px] w-1/5 bg-edge"></span>
			{/if}
		</div>
	{/if}
	<div
		class="absolute inset-0 flex flex-col items-center justify-center gap-0.5 p-0.5 text-center font-bold @min-[90px]:p-1.5 @min-[150px]:gap-1.5"
	>
		<Icon
			name={sq === 'buildNext' ? 'rocket' : icon}
			class="size-5 shrink-0 @min-[90px]:size-[30px] @min-[150px]:size-[46px] {sq === 'free'
				? 'type-learning text-fill'
				: sq === 'lost'
					? 'text-edge'
					: ''}"
		/>
		<span
			data-label={habit ? true : undefined}
			aria-hidden="true"
			class={[
				'line-clamp-2 w-full text-xs leading-[1.1] wrap-anywhere @min-[90px]:text-[13px] @min-[90px]:leading-tight @min-[150px]:text-base',
				sq === 'lost' && 'line-through'
			]}
		>
			{sq === 'buildNext' ? 'Next month' : ready ? 'Ready' : label}
		</span>
	</div>
	<StateBadge
		state={sq}
		class="absolute top-0.5 right-0.5 size-4 @min-[90px]:top-1.5 @min-[90px]:right-1.5 @min-[90px]:size-[22px] {ready
			? 'bg-white! text-ink!'
			: ''}"
	/>
</div>
