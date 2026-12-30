<script lang="ts">
	import type { TodayRowData, TodayRowView } from '#lib/game/types.ts';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { tick, type Snippet } from 'svelte';
	import { prefersReducedMotion, Spring } from 'svelte/motion';
	import { burst, tap } from '#lib/components/card/celebrate.ts';
	import Check from 'phosphor-svelte/lib/Check';
	import Plus from 'phosphor-svelte/lib/Plus';
	import Icon from '#lib/components/ui/Icon.svelte';
	import StateBadge from '#lib/components/ui/StateBadge.svelte';
	import { squareLabel } from '#lib/game/square-state.ts';

	type Props = {
		row: TodayRowData;
		/** The day being logged (YYYY-MM-DD). */
		day: string;
		/** The page's own query (e.g. "&day=2026-10-19"), carried through the form actions. */
		keep: string;
		/** Called with a message when the server refuses a check-in or can't be reached. */
		onerror?: (message: string) => void;
		/** Called when the name is clicked; the page opens the habit pop-up in place. */
		onopen?: (event: MouseEvent, href: string) => void;
	};

	let { row, day, keep, onerror, onopen }: Props = $props();

	const href = $derived(
		resolve('/(app)/card/squares/[id]', { id: row.squareId }) + keep.replace('&', '?')
	);
	/** What the row shows while a check-in is on its way; null shows the server's row. */
	let pending = $state<TodayRowView | null>(null);
	/** True from submit until the server answers; stops a double tap logging twice. */
	let busy = $state(false);
	const view = $derived(pending ?? row);
	const percent = $derived(Math.round(Math.min(Math.max(view.progress, 0), 1) * 100));
	const scale = new Spring(1, { stiffness: 0.3, damping: 0.4 });
	// The row's main button: + normally, the check once the day's target is met.
	// Found by attribute: two branches binding one ref would race when one swaps for the other.
	let li = $state<HTMLLIElement>();

	/** Pop & burst (spec §4.7), then an optimistic update that rolls back if the server refuses. */
	// `next` is read when the form is submitted: enhance keeps the callback it was mounted with, so
	// reading the row then (not at mount) keeps the view in step with the latest data.
	function optimistic(next: () => TodayRowView | null, celebrate: boolean): SubmitFunction {
		return ({ submitter, cancel }) => {
			// Only + is guarded: an undo right after a log is legitimate.
			if (celebrate) {
				if (busy) return cancel();
				busy = true;
			}
			// A button that goes away (− at zero, + once met, the check on undo) hands focus to the row's main button.
			// When the row itself moves to another section, its neighbour in the list takes the focus.
			const hadFocus = submitter === document.activeElement;
			const keyboard = submitter?.matches(':focus-visible');
			const rows = [li, li?.nextElementSibling, li?.previousElementSibling];
			const view = next();
			if (view) pending = view;
			if (celebrate) {
				tap();
				if (!prefersReducedMotion.current) {
					scale.set(0.85, { instant: true });
					scale.target = 1;
				}
				const box = submitter?.getBoundingClientRect();
				if (box) {
					void burst(
						{
							x: (box.left + box.width / 2) / window.innerWidth,
							y: (box.top + box.height / 2) / window.innerHeight
						},
						prefersReducedMotion.current
					);
				}
			}
			return async ({ result, update }) => {
				if (result.type === 'failure' || result.type === 'error') {
					pending = null;
					busy = false;
					const message =
						result.type === 'failure' && typeof result.data?.message === 'string'
							? result.data.message
							: "Couldn't save that. Try again.";
					onerror?.(message);
					return;
				}
				// The action redirects back to this same day (so a no-JS refresh never re-posts). With
				// JavaScript, reload the data in place instead of following it, so the page keeps its
				// scroll position and focus.
				if (result.type === 'redirect') await refreshAll();
				else await update();
				pending = null;
				busy = false;
				await tick();
				// Only when nothing else took the focus while the save was on its way.
				const idle = !document.activeElement || document.activeElement === document.body;
				if (hadFocus && idle && !submitter?.isConnected) {
					const button = rows
						.find((el) => el?.isConnected)
						?.querySelector<HTMLElement>('[data-primary]');
					(button ?? document.querySelector<HTMLElement>('[data-today-top]'))?.focus({
						preventScroll: !keyboard
					});
				}
			};
		};
	}

	// The day's target is met: the check is the undo action.
	const met = $derived(view.count > 0 && view.state === 'complete');
	const button =
		'grid size-11 shrink-0 place-items-center rounded-full text-xl font-bold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink';
</script>

<!-- The row is the habit's tint, filling left to right with its color. -->
<li
	bind:this={li}
	data-square={row.squareId}
	class="type-{row.category} relative flex min-h-16 items-center gap-3 overflow-hidden rounded-[18px] bg-tint py-2.5 pr-2.5 pl-3.5"
>
	<span
		aria-hidden="true"
		data-fill={percent}
		class={[
			'absolute inset-y-0 left-0 bg-fill duration-400 motion-safe:transition-[width]',
			percent > 0 && percent < 100 && 'border-r-2 border-edge'
		]}
		style:width="{percent}%"
	></span>
	<div
		role="img"
		aria-label={squareLabel(row.name, view.state, view.progress)}
		data-state={view.state}
		class={[
			'relative grid size-9 shrink-0 place-items-center',
			prefersReducedMotion.current && 'transition-opacity duration-200'
		]}
		style:transform="scale({scale.current})"
		style:opacity={prefersReducedMotion.current && pending ? 0.6 : 1}
	>
		<Icon name={row.icon} size={30} />
		<StateBadge
			state={view.state}
			class="absolute -top-1.5 -right-1.5 size-[18px] ring-2 ring-tint"
		/>
	</div>
	<div class="relative min-w-0 flex-1">
		<p class="truncate text-base leading-tight font-bold">
			<!-- eslint-disable svelte/no-navigation-without-resolve -- resolve() can't carry the ?day= query -->
			<a
				{href}
				onclick={(event) => onopen?.(event, href)}
				class="focus-visible:outline-3 focus-visible:-outline-offset-2 focus-visible:outline-ink"
			>
				{row.name}
			</a>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		</p>
		<p class="mt-0.5 text-[13px] leading-tight">{view.text}</p>
		{#if row.bingo && !pending}
			<p class="mt-0.5 text-[13px] leading-tight font-extrabold">Completes a bingo</p>
		{/if}
	</div>
	{#snippet undo(cls: string, ref: boolean, icon: Snippet)}
		<form
			method="POST"
			class="relative"
			action={`?/unlog${keep}`}
			use:enhance={optimistic(() => row.ifUndone, false)}
		>
			<input type="hidden" name="squareId" value={row.squareId} />
			<input type="hidden" name="date" value={day} />
			{#if ref}
				<button type="submit" data-primary aria-label="Undo one {row.name}" class={[button, cls]}>
					{@render icon()}
				</button>
			{:else}
				<button type="submit" aria-label="Undo one {row.name}" class={[button, cls]}>
					{@render icon()}
				</button>
			{/if}
		</form>
	{/snippet}
	{#snippet checkIcon()}<Check weight="bold" aria-hidden="true" />{/snippet}
	{#snippet minusIcon()}−{/snippet}
	{#if met}
		{@render undo('bg-ink text-white', true, checkIcon)}
	{:else}
		{#if view.count > 0}
			{@render undo('bg-surface text-ink', false, minusIcon)}
		{/if}
		<form
			method="POST"
			class="relative"
			action={`?/log${keep}`}
			use:enhance={optimistic(() => row.ifLogged, true)}
		>
			<input type="hidden" name="squareId" value={row.squareId} />
			<input type="hidden" name="date" value={day} />
			<button
				type="submit"
				data-primary
				aria-label="Log {row.name}"
				aria-busy={busy}
				aria-disabled={busy}
				class={[button, 'bg-ink text-white', busy && 'opacity-70 motion-safe:scale-95']}
			>
				<Plus weight="bold" aria-hidden="true" />
			</button>
		</form>
	{/if}
</li>
