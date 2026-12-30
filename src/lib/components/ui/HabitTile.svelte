<script lang="ts">
	import type { CategoryId } from '#lib/game/categories.ts';
	import Icon from './Icon.svelte';

	type Props = {
		icon: string;
		/** The habit's type; null for a private habit. */
		category: CategoryId | null;
		/** Pixels. */
		size?: number;
		/** 0..1, filled from the bottom. */
		progress?: number;
	};
	let { icon, category, size = 52, progress = 1 }: Props = $props();

	const percent = $derived(Math.round(Math.min(Math.max(progress, 0), 1) * 100));
</script>

<span
	aria-hidden="true"
	class="type-{category ??
		'other'} relative grid shrink-0 place-items-center overflow-hidden bg-tint text-ink"
	style="width: {size}px; height: {size}px; border-radius: {Math.round(size * 0.3)}px"
>
	<span data-fill={percent} class="absolute inset-x-0 bottom-0 bg-fill" style:height="{percent}%"
	></span>
	<Icon name={icon} size={Math.round(size * 0.54)} class="relative" />
</span>
