<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import Icon from '#lib/components/ui/Icon.svelte';
	import type { TodayRowData } from '#lib/game/types.ts';
	import TodayRow from './TodayRow.svelte';

	type Props = Omit<ComponentProps<typeof TodayRow>, 'row'> & {
		id: string;
		heading: string;
		rows: TodayRowData[];
		/** A closed list with its count, opened with a tap (also without JavaScript). */
		folded?: boolean;
		open?: boolean;
		/** The page's first section: its heading takes focus when a row leaves nothing beside it. */
		top?: boolean;
	};

	let {
		id,
		heading,
		rows,
		folded = false,
		open = $bindable(false),
		top = false,
		...row
	}: Props = $props();

	const title = 'text-[15px] font-extrabold';
</script>

{#snippet list()}
	<ul class="flex flex-col gap-2">
		{#each rows as data (data.squareId)}
			<TodayRow row={data} {...row} />
		{/each}
	</ul>
{/snippet}

{#if rows.length > 0}
	<section aria-labelledby={id} class="flex flex-col">
		{#if folded}
			<details bind:open class="group">
				<summary
					class="flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-row focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink [&::-webkit-details-marker]:hidden"
				>
					<Icon name="caret-right" class="group-open:rotate-90 motion-safe:transition-transform" />
					<h2 {id} class={title}>{heading} ({rows.length})</h2>
				</summary>
				{@render list()}
			</details>
		{:else}
			<h2 {id} {...top ? { 'data-today-top': true, tabindex: -1 } : {}} class={['mb-2', title]}>
				{heading}
			</h2>
			{@render list()}
		{/if}
	</section>
{/if}
