<script lang="ts">
	import { resolve } from '$app/paths';
	import type { CardSize } from '#lib/game/card-layout.ts';
	import type { CategoryId } from '#lib/game/categories.ts';
	import type { SquareState } from '#lib/game/square-state.ts';
	import BingoSquare from './BingoSquare.svelte';

	type Props = {
		size: CardSize;
		squares: {
			/** A habit square's id: it links to its habit sheet. */
			id?: string;
			icon: string;
			name: string;
			/** The habit's type, which colors the square. */
			category?: CategoryId;
			state: SquareState;
			/** 0–1, how full the square is. */
			progress?: number;
			/** The center square, which leads to next month's card (spec §3.5). */
			link?: boolean;
		}[];
		/** Opens a habit sheet over the card instead of following its link (shallow routing). */
		onopen?: (event: MouseEvent, href: string) => void;
		/** Lines just completed: their squares ripple in sequence (spec §4.7). */
		highlight?: number[][];
	};

	let { size, squares, onopen, highlight = [] }: Props = $props();

	// Each square's ripple delay: its place along the first completed line it's on.
	const delays = $derived.by(() => {
		const delay: Record<number, number> = {};
		for (const line of highlight) {
			line.forEach((index, step) => {
				delay[index] ??= step * 80;
			});
		}
		return delay;
	});

	const linkClass =
		'block rounded-square focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink';
</script>

{#snippet face(square: Props['squares'][number])}
	<BingoSquare
		icon={square.icon}
		label={square.name}
		category={square.category}
		state={square.state}
		progress={square.progress}
	/>
{/snippet}

<!-- Wide screens stop the board growing: a 3×3 has 168px squares, so they never look empty. -->
<div
	class={[
		'grid w-full',
		size === 5
			? 'gap-1 [--radius-square:12px] md:max-w-[640px] md:gap-2 md:[--radius-square:18px]'
			: 'gap-2 md:max-w-[528px] md:gap-3'
	]}
	style:grid-template-columns="repeat({size}, minmax(0, 1fr))"
>
	{#each squares as square, index (index)}
		<div
			class={[index in delays && 'ripple']}
			style:animation-delay={index in delays ? `${delays[index]}ms` : undefined}
		>
			{#if square.link}
				<a href={resolve('/(app)/card/next')} class={linkClass}>{@render face(square)}</a>
			{:else if square.id}
				{@const href = resolve('/(app)/card/squares/[id]', { id: square.id })}
				<a {href} onclick={(event) => onopen?.(event, href)} class={linkClass}>
					{@render face(square)}
				</a>
			{:else}
				{@render face(square)}
			{/if}
		</div>
	{/each}
</div>
