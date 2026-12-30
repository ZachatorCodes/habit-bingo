<script lang="ts">
	import Plus from 'phosphor-svelte/lib/Plus';
	import { enhance, type SubmitFunction } from '$app/forms';
	import BingoSquare from '#lib/components/card/BingoSquare.svelte';
	import type { CardSize } from '#lib/game/card-layout.ts';
	import type { CategoryId } from '#lib/game/categories.ts';

	type Props = {
		size: CardSize;
		/** By position; null at the center. */
		squares: ({
			position: number;
			ref: string;
			habit: { icon: string; name: string; category: CategoryId } | null;
		} | null)[];
		/** The chosen square's position. */
		selected: number | null;
		/** Added to form actions, so they stay on next month's card. */
		keep?: string;
		onchoose: (position: number | null) => void;
		/** Handles the swap form's submit. */
		save: SubmitFunction;
	};
	let { size, squares, selected, keep = '', onchoose, save }: Props = $props();

	const from = $derived(selected === null ? null : squares[selected]);

	/** Choosing and letting go need no request; a tap on a second square submits the swap. */
	function tap(event: MouseEvent, position: number) {
		if (from && position !== selected) return;
		event.preventDefault();
		onchoose(position === selected ? null : position);
	}
</script>

<!-- One form, no JavaScript needed: the first tap puts the square in the address, the second swaps. -->
<form
	method="POST"
	action={`?/swap${keep}`}
	use:enhance={save}
	aria-label="Your board"
	class={[
		'grid w-full',
		size === 5
			? 'gap-1 [--radius-square:12px] md:max-w-[640px] md:gap-2 md:[--radius-square:18px]'
			: 'gap-2 md:max-w-[528px] md:gap-3'
	]}
	style:grid-template-columns="repeat({size}, minmax(0, 1fr))"
>
	{#if keep}<input type="hidden" name="for" value="next" />{/if}
	{#if from}<input type="hidden" name="from" value={from.ref} />{/if}
	{#each squares as square, position (position)}
		{#if square}
			<button
				id="square-{position}"
				type="submit"
				name={from ? 'to' : 'square'}
				value={from ? square.ref : position}
				formmethod={from ? undefined : 'GET'}
				formaction={from ? undefined : '?'}
				aria-pressed={position === selected}
				aria-label={square.habit?.name ?? 'Pick a habit'}
				onclick={(event) => tap(event, position)}
				class={[
					'block min-w-0 rounded-square focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink',
					position === selected && 'ring-4 ring-ink'
				]}
			>
				{#if square.habit}
					<BingoSquare
						icon={square.habit.icon}
						label={square.habit.name}
						category={square.habit.category}
						state="empty"
					/>
				{:else}
					<span
						class="flex aspect-square flex-col items-center justify-center gap-0.5 rounded-square border-2 border-dashed border-ink bg-surface p-0.5 text-xs leading-tight font-bold text-ink"
					>
						<Plus weight="bold" size={20} aria-hidden="true" />
						Pick a habit
					</span>
				{/if}
			</button>
		{:else}
			<BingoSquare icon="star" label="Free" state="free" />
		{/if}
	{/each}
</form>
