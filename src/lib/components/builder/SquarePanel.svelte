<script lang="ts">
	import Shuffle from 'phosphor-svelte/lib/Shuffle';
	import { enhance, type SubmitFunction } from '$app/forms';
	import HabitForm from '#lib/components/habits/HabitForm.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import HabitTile from '#lib/components/ui/HabitTile.svelte';
	import Icon from '#lib/components/ui/Icon.svelte';
	import TextField from '#lib/components/ui/TextField.svelte';
	import type { PickedHabit } from '#lib/game/card-draft.ts';
	import { CATEGORIES } from '#lib/game/categories.ts';
	import { describeRule } from '#lib/game/habit-rules.ts';
	import type { HabitInput } from '#lib/game/types.ts';

	type Props = {
		square: { position: number; ref: string } & (
			| { habit: null }
			| {
					habit: PickedHabit;
					target: number;
					starting: number;
					normal: number | null;
					range: { min: number; max: number };
			  }
		);
		/** Habits that aren't on the card. */
		choices: PickedHabit[];
		/** Where Surprise me picks from; null when there is nothing left. */
		surprise: 'library' | 'starter' | null;
		/** Check-ins that replacing this habit would delete. */
		logged: number;
		/** The New habit form's values, and what was wrong with them. */
		values: HabitInput;
		errors?: Record<string, string>;
		/** A refused target: what was typed, and why. */
		target?: string;
		targetError?: string;
		keep: string;
		save: SubmitFunction;
	};
	let {
		square,
		choices,
		surprise,
		logged,
		values,
		errors,
		target,
		targetError,
		keep,
		save
	}: Props = $props();

	const query = $derived(`${keep}&square=${square.position}`);
	const groups = $derived(
		CATEGORIES.map((category) => ({
			category,
			habits: choices.filter((habit) => habit.category === category.id)
		})).filter((group) => group.habits.length > 0)
	);

	function step(event: MouseEvent, by: 1 | -1) {
		const button = event.currentTarget as HTMLButtonElement;
		const input = button.form!.elements.namedItem('target') as HTMLInputElement;
		if (by === 1) input.stepUp();
		else input.stepDown();
	}

	const summaryClass =
		'group flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-xl font-extrabold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink [&::-webkit-details-marker]:hidden';
	const stepClass =
		'size-11 shrink-0 rounded-full border border-control bg-surface text-xl font-extrabold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink [@media(scripting:none)]:hidden';
</script>

{#snippet summary(label: string)}
	<summary class={summaryClass}>
		<Icon name="caret-right" class="group-open:rotate-90 motion-safe:transition-transform" />{label}
	</summary>
{/snippet}

{#snippet habitList()}
	{#if logged > 0}
		<p class="type-fitness flex items-center gap-2 rounded-xl bg-tint px-4 py-3 font-bold text-ink">
			<Icon name="warning" />
			<span>
				{logged}
				{logged === 1 ? 'check-in' : 'check-ins'} will be deleted when you save.
			</span>
		</p>
	{/if}
	<form method="POST" action={`?/place${query}`} use:enhance={save} class="flex flex-col gap-4">
		<input type="hidden" name="square" value={square.ref} />
		{#if surprise}
			<div>
				<Button type="submit" formaction={`?/surprise${query}`}>
					<Shuffle weight="bold" size={18} aria-hidden="true" />
					Surprise me{surprise === 'starter' ? ' (adds a Quick start habit)' : ''}
				</Button>
			</div>
		{/if}
		{#each groups as group (group.category.id)}
			<fieldset class="flex flex-col gap-2">
				<legend class="mb-1.5 flex items-center gap-2 font-extrabold">
					<Icon name={group.category.icon} />
					{group.category.label}
				</legend>
				{#each group.habits as habit (habit.id)}
					<button
						type="submit"
						name="habitId"
						value={habit.id}
						class="flex min-h-11 items-center gap-3 rounded-2xl border border-control bg-surface p-3 text-left focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
					>
						<HabitTile icon={habit.icon} category={habit.category} size={40} />
						<span class="min-w-0 flex-1">
							<span class="block font-extrabold wrap-anywhere">{habit.name}</span>
							<span class="block text-sm text-muted">{describeRule(habit)}</span>
						</span>
					</button>
				{/each}
			</fieldset>
		{/each}
	</form>
	<details open={errors !== undefined}>
		{@render summary('New habit')}
		<!-- novalidate: the server validates every field, as on the habit library's own form. -->
		<form method="POST" action={`?/createHabit${query}`} novalidate class="mt-4" use:enhance={save}>
			<input type="hidden" name="square" value={square.ref} />
			<!-- Only a refused habit refills the form; other saves leave the typing alone. -->
			{#key errors}
				<HabitForm {values} {errors} submitLabel="Add to card" cancel={false} />
			{/key}
		</form>
	</details>
{/snippet}

<section
	aria-labelledby="square-title"
	class="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4"
>
	{#if square.habit}
		{@const habit = square.habit}
		<div class="flex items-center gap-3">
			<HabitTile icon={habit.icon} category={habit.category} size={44} />
			<div class="min-w-0">
				<h2 id="square-title" class="text-lg font-extrabold wrap-anywhere">{habit.name}</h2>
				<p class="text-sm text-muted">{describeRule({ ...habit, target: square.target })}</p>
			</div>
		</div>
		<p class="text-sm text-muted">Tap another square to swap them.</p>
		<details open={errors !== undefined}>
			{@render summary('Change habit')}
			<div class="mt-3 flex flex-col gap-4">{@render habitList()}</div>
		</details>
		<details open={targetError !== undefined}>
			{@render summary('Adjust target')}
			<!-- novalidate: the server explains a number that is out of range. -->
			<form
				method="POST"
				action={`?/target${query}`}
				novalidate
				use:enhance={save}
				class="mt-3 flex flex-col gap-3"
			>
				<input type="hidden" name="square" value={square.ref} />
				<div class="flex items-end gap-2">
					<button
						type="button"
						aria-label="One less"
						class={stepClass}
						onclick={(e) => step(e, -1)}
					>
						−
					</button>
					<div class="min-w-0 flex-1">
						<TextField
							label="Target"
							name="target"
							type="number"
							value={target ?? square.target}
							min={square.range.min}
							max={square.range.max}
							hint={square.normal === null ? undefined : `Normally ${square.normal}`}
							error={targetError}
						/>
					</div>
					<button type="button" aria-label="One more" class={stepClass} onclick={(e) => step(e, 1)}>
						+
					</button>
				</div>
				<div class="flex flex-wrap gap-3">
					<Button type="submit">Set target</Button>
					{#if square.target !== square.starting}
						<Button type="submit" variant="secondary" name="reset" value="1">
							Back to {square.starting}
						</Button>
					{/if}
				</div>
			</form>
		</details>
	{:else}
		<h2 id="square-title" class="text-lg font-extrabold">Pick a habit</h2>
		{@render habitList()}
	{/if}
</section>
