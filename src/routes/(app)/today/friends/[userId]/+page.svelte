<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import FriendDay from '#lib/components/today/FriendDay.svelte';
	import Seo from '#lib/components/ui/Seo.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<Seo
	title={data.friend.name}
	description="What your friend did today."
	path={page.url.pathname}
	noindex
/>

<!-- A friend's day as a page: without JavaScript, or when opened directly. -->
<section class="mx-auto flex max-w-lg flex-col gap-2 px-4 py-10">
	<a
		href={resolve('/(app)/today')}
		class="inline-flex min-h-11 items-center self-start font-bold underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
	>
		Back to Today
	</a>
	<FriendDay
		day={data.friend}
		titled
		message={form?.message}
		onrefresh={() => refreshAll().then(() => true)}
	/>
</section>
