<script lang="ts">
	import Shuffle from 'phosphor-svelte/lib/Shuffle';
	import { tick } from 'svelte';
	import Icon from '#lib/components/ui/Icon.svelte';
	import { enhance } from '$app/forms';
	import BuilderSteps from '#lib/components/builder/BuilderSteps.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import CardBoard from '#lib/components/card/CardBoard.svelte';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import HabitForm from '#lib/components/habits/HabitForm.svelte';
	import HabitPicker from '#lib/components/builder/HabitPicker.svelte';
	import SizePicker from '#lib/components/builder/SizePicker.svelte';
	import { page } from '$app/state';
	import Seo from '#lib/components/ui/Seo.svelte';
	import type { CategoryId } from '#lib/game/categories.ts';
	import type { SquareState } from '#lib/game/square-state.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const message = $derived(form && 'message' in form ? form.message : null);
	const createForm = $derived(form && 'errors' in form ? form : null);
	// svelte-ignore state_referenced_locally
	let picked = $state<string[]>(
		(form && 'selected' in form ? form.selected : undefined) ??
			// A habit archived after it was picked is no longer a choice.
			data.draft.habitIds.filter((id) => data.habits.some((h) => h.id === id))
	);
	let creating = $state(false);

	type PreviewSquare = { icon: string; name: string; category?: CategoryId; state: SquareState };
	/** The wide preview: picks in pick order, then placeholders, with the free centre in place. */
	const preview = $derived.by(() => {
		const size = data.draft.size;
		if (!size || data.need === null) return null;
		const chosen = picked.flatMap((id) => data.habits.find((h) => h.id === id) ?? []);
		const squares = Array.from<unknown, PreviewSquare>({ length: data.need }, (_, i) => {
			const habit = chosen[i];
			return habit
				? {
						icon: habit.icon,
						name: habit.name,
						category: habit.category,
						state: 'empty' as const
					}
				: { icon: 'star', name: 'Empty', state: 'empty' as const };
		});
		const centre = Math.floor((size * size) / 2);
		squares.splice(centre, 0, { icon: 'star', name: 'Free', state: 'free' });
		return { size, squares };
	});

	/** Stays on the Habits step: the new habit is added to the picks without losing the rest. */
	function trackCreated(formElement: HTMLFormElement) {
		return async ({
			result,
			update
		}: {
			result: { type: string; data?: Record<string, unknown> };
			update: (options?: { reset?: boolean }) => Promise<void>;
		}) => {
			await update({ reset: false });
			const created = result.type === 'success' ? result.data?.createdHabitId : null;
			if (typeof created === 'string') {
				picked = [...picked, created];
				creating = false;
			} else {
				formElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
			}
		};
	}
</script>

<Seo
	title="Build your card"
	description="Your Habit Bingo card and check-ins."
	path={page.url.pathname}
	noindex
/>

<PageHeader
	title={data.forNext
		? `Your ${data.monthName} card · starts ${data.monthName} 1`
		: `${data.draft.cardId ? 'Edit' : 'Build'} your ${data.monthName} card`}
	summary={data.forNext
		? `It starts on ${data.monthName} 1, and you can change it until the end of ${data.monthName} 2.`
		: 'Your progress is saved as you go.'}
/>

<section class="flex flex-col">
	<div
		class={[
			'flex w-full max-w-2xl flex-col gap-6',
			data.step === 'habits' ? 'lg:max-w-5xl' : 'md:max-w-[640px]'
		]}
	>
		<BuilderSteps
			steps={data.steps}
			current={data.step}
			completed={data.draft.completed}
			forNext={data.forNext}
		/>
		{#if message}
			<p
				id="step-error"
				role="alert"
				class="type-fitness rounded-xl bg-tint px-4 py-3 font-bold text-ink"
			>
				<Icon name="warning" />
				{message}
			</p>
		{/if}

		{#if data.step === 'size'}
			<form method="POST" action={`?/size${data.keep}`} use:enhance class="flex flex-col gap-6">
				<SizePicker
					selected={data.draft.size}
					habitCount={data.habits.length}
					errorId={message ? 'step-error' : undefined}
				/>
				<div><Button type="submit">Continue</Button></div>
			</form>
		{:else if data.step === 'habits'}
			<div class="flex flex-col gap-6 lg:grid lg:grid-cols-[1fr_380px] lg:items-start lg:gap-8">
				<div class="flex flex-col gap-6">
					<div>
						<h2 class="text-2xl font-extrabold">Pick your habits</h2>
						<p class="mt-1 text-muted">
							Choose {data.need} for {data.monthName}, or tick your must-haves and fill the rest at
							random. You can change any of them on the board.
						</p>
					</div>

					<details bind:open={creating} class="rounded-2xl border border-line bg-surface p-4">
						<summary
							class="group flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-xl font-extrabold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink [&::-webkit-details-marker]:hidden"
						>
							<Icon
								name="caret-right"
								class="group-open:rotate-90 motion-safe:transition-transform"
							/>New habit
						</summary>
						<!-- novalidate: the server validates every field, as on the habit library's own form. -->
						<form
							method="POST"
							action={`?/createHabit${data.keep}`}
							novalidate
							class="mt-4"
							use:enhance={({ formElement }) => trackCreated(formElement)}
						>
							{#key createForm?.values ?? data.values}
								<HabitForm
									values={createForm?.values ?? data.values}
									errors={createForm?.errors ?? {}}
									submitLabel="Add habit"
								/>
							{/key}
						</form>
					</details>

					<form
						method="POST"
						action={`?/habits${data.keep}`}
						use:enhance={() =>
							async ({ result, update }) => {
								await update({ reset: false });
								if (result.type !== 'success' || !Array.isArray(result.data?.selected)) return;
								picked = result.data.selected;
								await tick();
								document.getElementById('habits-continue')?.focus();
							}}
						class="flex flex-col gap-6"
					>
						{#if data.need !== null && picked.length < data.need}
							<div>
								<Button type="submit" variant="secondary" formaction={`?/fill${data.keep}`}>
									<Shuffle weight="bold" size={18} aria-hidden="true" />
									Fill the rest{data.fillAdds > 0
										? ` (adds ${data.fillAdds} Quick start ${data.fillAdds === 1 ? 'habit' : 'habits'})`
										: ''}
								</Button>
							</div>
						{/if}
						{#if data.habits.length === 0}
							<p class="rounded-2xl border border-dashed border-line bg-surface p-4 font-bold">
								You have no habits yet. Add one above.
							</p>
						{:else if data.need !== null}
							<HabitPicker
								habits={data.habits}
								bind:selected={picked}
								need={data.need}
								errorId={message ? 'step-error' : undefined}
							/>
						{/if}
						<div><Button type="submit" id="habits-continue">Continue</Button></div>
					</form>
				</div>
				<!-- The card taking shape beside the picker on wide screens. -->
				{#if preview}
					<section aria-label="Preview" class="hidden lg:sticky lg:top-4 lg:block">
						<CardBoard size={preview.size} squares={preview.squares} />
					</section>
				{/if}
			</div>
		{/if}

		{#if data.copyFrom || data.draft.completed.length > 0}
			<form method="POST" action={`?/discard${data.keep}`} use:enhance>
				<Button type="submit" variant="secondary">
					{data.copyFrom ? `Copy ${data.copyFrom} instead` : 'Start over'}
				</Button>
			</form>
		{/if}
	</div>
</section>
