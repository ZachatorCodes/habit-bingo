<script lang="ts">
	import Shuffle from 'phosphor-svelte/lib/Shuffle';
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import BoardEditor from '#lib/components/builder/BoardEditor.svelte';
	import BuilderSteps from '#lib/components/builder/BuilderSteps.svelte';
	import RewardsBox from '#lib/components/builder/RewardsBox.svelte';
	import SquarePanel from '#lib/components/builder/SquarePanel.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Icon from '#lib/components/ui/Icon.svelte';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import Seo from '#lib/components/ui/Seo.svelte';
	import { squareRef } from '#lib/game/card-draft.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	let selected = $state<number | null>(form?.square ?? data.selected);
	// Follows the typing, so changes to the board don't put the saved rewards back in the fields.
	// svelte-ignore state_referenced_locally
	let rewards = $state(form?.rewardValues ?? data.rewards);
	/** The board as it will be once every swap is saved; null when nothing is being saved. */
	let swapped = $state<typeof data.squares | null>(null);
	let saving = 0;
	let queue: Promise<void> = Promise.resolve();
	/** Read out after a change. */
	let said = $state('');
	/** A save that never reached the server, or failed there. */
	let unsaved = $state(false);
	let failures = 0;

	// "Copy October instead" lands on this same page with another board and other rewards.
	afterNavigate(({ type }) => {
		if (type === 'enter') return;
		selected = data.selected;
		rewards = data.rewards;
	});

	const squares = $derived(swapped ?? data.squares);
	const chosen = $derived(selected === null ? null : (squares[selected] ?? null));

	/** What was refused, while the square it was for is still chosen. */
	const refused = $derived(form?.at !== undefined && form.at === chosen?.ref ? form : null);

	const nameAt = (position: number) => squares[position]?.habit?.name ?? 'The empty square';

	type Result = Parameters<Exclude<Awaited<ReturnType<SubmitFunction>>, void>>[0]['result'];

	/** Saves one after another, in the order they were made, and shows the saved board after each. */
	function save(after: (result: Result) => unknown): SubmitFunction {
		return async ({ cancel }) => {
			const before = queue;
			const failuresBefore = failures;
			said = '';
			unsaved = false;
			let done = () => {};
			queue = new Promise((resolve) => (done = resolve));
			saving += 1;
			const finish = () => {
				saving -= 1;
				if (saving === 0) swapped = null;
				done();
			};
			await before;
			// Made on top of a change that wasn't saved, so it no longer fits the board.
			if (failures > failuresBefore) {
				finish();
				return cancel();
			}
			return async ({ result, update }) => {
				if (result.type === 'error') {
					// Stay here: the default is an error page, which loses what was typed.
					failures += 1;
					unsaved = true;
					return finish();
				}
				const focused = document.activeElement;
				try {
					// A refused change means this page is out of date, so refresh then too.
					await update({ reset: false, refreshAll: true, navigate: false });
				} finally {
					finish();
				}
				// Showing the result drops the focus; give it back unless it has moved on.
				await tick();
				if (document.activeElement === document.body && focused instanceof HTMLElement)
					focused.focus();
				await after(result);
			};
		};
	}

	function trackTyping({ target }: Event) {
		if (target instanceof HTMLInputElement && target.name in rewards)
			rewards[target.name as keyof typeof rewards] = target.value;
	}

	const swap: SubmitFunction = (input) => {
		const from = selected!;
		const to = Number.parseInt(String(input.formData.get('to')));
		const text = `${nameAt(from)} and ${nameAt(to)} swapped places.`;
		const move = (source: number, position: number) => {
			const square = squares[source]!;
			return { ...square, position, ref: squareRef(position, square.habit?.id ?? null) };
		};
		swapped = squares.with(from, move(to, from)).with(to, move(from, to));
		selected = null;
		return save((result) => {
			if (result.type === 'success') said = text;
		})(input);
	};

	async function focusSquare(position: number) {
		await tick();
		document.getElementById(`square-${position}`)?.focus();
	}

	async function focusProblem() {
		await tick();
		const field = document.querySelector<HTMLElement>('main [aria-invalid="true"]');
		// Its section may have been closed by hand; a hidden field can't take the focus.
		field?.closest('details')?.setAttribute('open', '');
		field?.focus();
	}

	const changeSquare: SubmitFunction = (input) => {
		const position = selected!;
		return save(async (result) => {
			if (result.type !== 'success') return focusProblem();
			said = result.data?.placed ? `${result.data.placed} is on the board.` : 'Target set.';
			// Done with this square: the next tap should choose another, not move the new habit.
			if (result.data?.placed) selected = null;
			await focusSquare(position);
		})(input);
	};

	const shuffle = save((result) => {
		if (result.type === 'success') said = 'Board shuffled.';
	});

	const start = save(async (result) => {
		if (result.type === 'success') {
			rewards = data.rewards;
			said = 'Rewards saved.';
		} else if (result.type === 'failure' && typeof result.data?.square === 'number') {
			selected = result.data.square;
			await focusSquare(selected);
		} else await focusProblem();
	});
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
		: `${data.editing ? 'Edit' : 'Build'} your ${data.monthName} card`}
	summary={data.forNext
		? `It starts on ${data.monthName} 1, and you can change it until the end of ${data.monthName} 2.`
		: 'Your progress is saved as you go.'}
/>

<p class="sr-only" role="status">{said}</p>

<div class="flex w-full max-w-5xl flex-col gap-6">
	{#if data.steps.length > 1}
		<div class="md:max-w-[640px]">
			<BuilderSteps
				steps={data.steps}
				current="board"
				completed={['size', 'habits']}
				forNext={data.forNext}
			/>
		</div>
	{/if}
	<div
		class="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_24rem]"
	>
		<div class="flex flex-col gap-4">
			<h2 class="sr-only">Your board</h2>
			<!-- Kept short, so the chosen square's panel is on screen on a phone. -->
			<div class="flex items-center justify-between gap-3">
				<div>
					{#if data.copiedFrom}
						<p class="font-bold">Copied from {data.copiedFrom}.</p>
					{/if}
					<p class="text-muted">Tap a square to change it, or two to swap them.</p>
				</div>
				<form method="POST" action={`?/shuffle${data.keep}`} use:enhance={shuffle} class="shrink-0">
					<Button type="submit" variant="secondary">
						<Shuffle weight="bold" size={18} aria-hidden="true" />
						Shuffle
					</Button>
				</form>
			</div>
			{#if data.daysLeft !== null}
				<p class="font-bold">
					Monthly targets are shortened for the {data.daysLeft}
					{data.daysLeft === 1 ? 'day' : 'days'} left.
				</p>
			{/if}
			{#if unsaved || form?.message}
				<p
					role="alert"
					class="type-fitness flex items-center gap-2 rounded-xl bg-tint px-4 py-3 font-bold text-ink"
				>
					<Icon name="warning" />
					{unsaved ? 'Not saved. Check your connection and try again.' : form?.message}
				</p>
			{/if}
			<BoardEditor
				size={data.size}
				{squares}
				{selected}
				keep={data.keep}
				onchoose={(position) => (selected = position)}
				save={swap}
			/>
		</div>

		<div class="flex flex-col gap-6">
			{#if chosen}
				{#key chosen.ref}
					<SquarePanel
						square={chosen}
						choices={data.choices}
						surprise={data.surprise}
						logged={(chosen.habit && data.logged[chosen.habit.id]) ?? 0}
						values={refused?.values ?? data.values}
						errors={refused?.errors}
						target={refused?.target}
						targetError={refused?.targetError}
						keep={data.keep}
						save={changeSquare}
					/>
				{/key}
			{/if}

			<!-- novalidate: the server explains a missing or long reward beside its field. -->
			<form
				method="POST"
				action={`?/start${data.keep}`}
				novalidate
				use:enhance={start}
				oninput={trackTyping}
				class="flex flex-col gap-4"
			>
				<RewardsBox
					values={rewards}
					middle={data.sixtyThreshold}
					missing={data.rewardsMissing}
					errors={form?.rewardErrors}
					action={`?/rewards${data.keep}`}
				/>
				{#if data.losing > 0}
					<p
						class="type-fitness flex items-center gap-2 rounded-xl bg-tint px-4 py-3 font-bold text-ink"
					>
						<Icon name="warning" />
						<span>
							Saving deletes {data.losing}
							{data.losing === 1 ? 'check-in' : 'check-ins'}.
						</span>
					</p>
				{/if}
				{#if !data.editing && !data.forNext}
					<p class="text-muted">You can change everything for 48 hours after you start.</p>
				{/if}
				<div>
					<Button type="submit">
						{data.editing
							? 'Save changes'
							: data.forNext
								? `Save ${data.monthName} card`
								: 'Start card'}
					</Button>
				</div>
			</form>

			{#if data.copiedFrom}
				<!-- A <details> asks first, so it works without JavaScript too. -->
				<details>
					<summary
						class="group flex min-h-11 w-fit cursor-pointer list-none items-center gap-1 rounded-xl font-extrabold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink [&::-webkit-details-marker]:hidden"
					>
						<Icon
							name="caret-right"
							class="group-open:rotate-90 motion-safe:transition-transform"
						/>
						Start fresh
					</summary>
					<form method="POST" action={`?/fresh${data.keep}`} use:enhance class="mt-3">
						<p class="mb-3 text-muted">This clears the board. Your rewards stay.</p>
						<Button type="submit" variant="secondary">Clear and start fresh</Button>
					</form>
				</details>
			{:else}
				<form method="POST" action={`?/discard${data.keep}`} use:enhance>
					<Button type="submit" variant="secondary">
						{data.editing
							? 'Cancel editing'
							: data.copyFrom
								? `Copy ${data.copyFrom} instead`
								: 'Start over'}
					</Button>
				</form>
			{/if}
		</div>
	</div>
</div>
