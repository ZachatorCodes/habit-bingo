<script lang="ts">
	import type { SquareState } from '#lib/game/square-state.ts';
	import Check from 'phosphor-svelte/lib/Check';
	import Clock from 'phosphor-svelte/lib/Clock';
	import Shield from 'phosphor-svelte/lib/Shield';
	import X from 'phosphor-svelte/lib/X';

	/** The state in a small round mark, so it never rests on color alone. Some states have none. */
	type Props = { state: SquareState; class?: string };
	let { state, class: className = 'size-6' }: Props = $props();

	const looks = {
		complete: { Glyph: Check, color: 'bg-ink' },
		held: { Glyph: Shield, color: 'bg-edge' },
		atRisk: { Glyph: Clock, color: 'bg-edge' },
		lost: { Glyph: X, color: 'type-other bg-edge' }
	};
	const look = $derived(state in looks ? looks[state as keyof typeof looks] : null);
</script>

{#if look}
	<span
		aria-hidden="true"
		data-badge={state}
		class={['grid place-items-center rounded-full text-white', look.color, className]}
	>
		<look.Glyph weight="bold" size="60%" aria-hidden="true" />
	</span>
{/if}
