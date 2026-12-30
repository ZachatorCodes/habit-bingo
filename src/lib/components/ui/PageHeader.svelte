<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		title: string;
		summary?: string;
		/** Before the title, e.g. a person's avatar. */
		leading?: Snippet;
		/** After the title, e.g. a group's member avatars. */
		aside?: Snippet;
		/** Width and side padding, on pages without the app's own. */
		class?: string;
	};
	let { title, summary, leading, aside, class: className }: Props = $props();
</script>

<header
	class={[
		'flex items-center gap-3 pt-[calc(1.5rem+var(--safe-top))] pb-4 md:pt-[calc(2rem+var(--safe-top))]',
		className
	]}
>
	{@render leading?.()}
	<div class="min-w-0 flex-1">
		<h1
			class="text-[28px] leading-tight font-extrabold tracking-tight wrap-anywhere md:text-[34px]"
		>
			{title}
		</h1>
		{#if summary}
			<p class="mt-1 text-[15px] wrap-anywhere text-muted">{summary}</p>
		{/if}
	</div>
	{@render aside?.()}
</header>
