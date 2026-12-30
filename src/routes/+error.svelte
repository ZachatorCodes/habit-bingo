<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Button from '#lib/components/ui/Button.svelte';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import HabitTile from '#lib/components/ui/HabitTile.svelte';

	const notFound = $derived(page.status === 404);
</script>

<svelte:head>
	<title>{notFound ? 'Page not found' : 'Something went wrong'} · Habit Bingo</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<PageHeader
	class="mx-auto max-w-[480px] px-4"
	title={notFound ? 'Page not found' : 'Something went wrong'}
	summary={notFound
		? "That square isn't on the board."
		: 'Sorry about that. Please try again in a moment.'}
/>

<div class="mx-auto max-w-[480px] px-4">
	<section class="panel">
		<div class="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-6 text-center">
			<HabitTile icon={notFound ? 'map-trifold' : 'warning'} category="learning" size={64} />
			{#if page.error?.errorId}
				<p class="text-[11px] text-muted">Reference: {page.error.errorId}</p>
			{/if}
			<Button href={resolve('/')}>Go home</Button>
		</div>
	</section>
</div>
