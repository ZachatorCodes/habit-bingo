<script lang="ts">
	import { avatarType } from '#lib/game/icons.ts';
	import Icon from './Icon.svelte';

	/** A person's or group's round picture, in the color its icon always has. */
	let {
		icon,
		size = 40,
		class: className
	}: { icon: string; size?: number; class?: string } = $props();
</script>

<span
	aria-hidden="true"
	class={[
		`type-${avatarType(icon)} grid shrink-0 place-items-center rounded-full bg-fill text-ink`,
		className
	]}
	style="width: {size}px; height: {size}px"
>
	<Icon name={icon} size={Math.round(size * 0.6)} />
</span>
