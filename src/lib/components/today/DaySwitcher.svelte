<script lang="ts">
	import { resolve } from '$app/paths';
	import { addDays, weekday } from '#lib/game/calendar.ts';

	type Props = {
		/** The days that can be logged, newest first (today and up to 3 before). */
		days: string[];
		selected: string;
		today: string;
	};

	let { days, selected, today }: Props = $props();

	const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
	const label = (day: string) =>
		day === today ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : WEEKDAYS[weekday(day)];
	/** Short on screen, so four days fit a phone's width; the full day is the link's name. */
	const short = (day: string) =>
		label(day).endsWith('day') && label(day).length > 5 && label(day) !== 'Yesterday'
			? label(day).slice(0, 3)
			: label(day);
	const linkClass = (day: string) => [
		'inline-flex min-h-11 items-center rounded-full border px-4 py-1.5 text-sm font-bold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink',
		day === selected ? 'border-ink bg-ink text-white' : 'border-control bg-surface text-ink'
	];
</script>

{#if days.length > 1}
	<nav aria-label="Day" class="flex flex-wrap gap-2">
		{#each days as day (day)}
			{#if day === today}
				<a
					href={resolve('/(app)/today')}
					aria-current={day === selected ? 'date' : undefined}
					aria-label={label(day)}
					class={linkClass(day)}
				>
					{short(day)}
				</a>
			{:else}
				<!-- eslint-disable svelte/no-navigation-without-resolve -- resolve() can't carry the ?day= query -->
				<a
					href={`${resolve('/(app)/today')}?day=${day}`}
					aria-current={day === selected ? 'date' : undefined}
					aria-label={label(day)}
					class={linkClass(day)}
				>
					{short(day)}
				</a>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			{/if}
		{/each}
	</nav>
{/if}
