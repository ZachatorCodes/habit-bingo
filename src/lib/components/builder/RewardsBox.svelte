<script lang="ts">
	import Button from '#lib/components/ui/Button.svelte';
	import Icon from '#lib/components/ui/Icon.svelte';
	import TextField from '#lib/components/ui/TextField.svelte';
	import type { Rewards } from '#lib/game/types.ts';

	type Props = {
		values: Rewards;
		/** Squares needed for the middle reward. */
		middle: number;
		/** Whether a reward still has to be written. */
		missing: boolean;
		errors?: Partial<Record<string, string>>;
		/** Where Save rewards posts, inside the page's save form. */
		action: string;
	};
	let { values, middle, missing, errors = {}, action }: Props = $props();

	const fields = $derived([
		{ name: 'bingo', label: 'First bingo' },
		{ name: 'sixty', label: `${middle} squares` },
		{ name: 'blackout', label: 'Blackout' }
	] as const);
	const needsYou = $derived(missing || Object.keys(errors).length > 0);
</script>

<!-- The fields only: the page's save form holds them, so typed rewards are saved with the card. -->
<section
	aria-labelledby="rewards-title"
	class="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4"
>
	<h2 id="rewards-title" class="text-lg font-extrabold">Rewards</h2>
	{#if !missing}
		<dl class="flex flex-col gap-1">
			{#each fields as field (field.name)}
				<div class="flex gap-2">
					<dt class="shrink-0 text-muted">{field.label}</dt>
					<dd class="min-w-0 font-bold wrap-anywhere">{values[field.name]}</dd>
				</div>
			{/each}
		</dl>
	{/if}
	<details open={needsYou}>
		<summary
			class="group flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-xl font-extrabold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink [&::-webkit-details-marker]:hidden"
		>
			<Icon name="caret-right" class="group-open:rotate-90 motion-safe:transition-transform" />
			{missing ? 'Write your rewards' : 'Edit rewards'}
		</summary>
		<div class="mt-3 flex flex-col gap-4">
			{#each fields as field (field.name)}
				<TextField
					label={field.label}
					name={field.name}
					value={values[field.name]}
					hint="What will you treat yourself to?"
					error={errors[field.name]}
				/>
			{/each}
			<div>
				<Button type="submit" variant="secondary" formaction={action}>Save rewards</Button>
			</div>
		</div>
	</details>
</section>
