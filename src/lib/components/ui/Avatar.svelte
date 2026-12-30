<script lang="ts">
	import { avatarType } from '#lib/game/icons.ts';
	import Icon from './Icon.svelte';

	/** A person's or group's round picture: their photo, or an icon in the color it always has. */
	let {
		icon,
		photo = null,
		size = 40,
		class: className
	}: { icon: string; photo?: string | null; size?: number; class?: string } = $props();
</script>

<span
	aria-hidden="true"
	class={[
		`type-${avatarType(icon)} relative grid shrink-0 place-items-center rounded-full bg-fill text-ink`,
		className
	]}
	style="width: {size}px; height: {size}px"
>
	<Icon name={icon} size={Math.round(size * 0.6)} />
	{#if photo}
		<!-- Over the icon, which shows through if the photo can't load, with or without JavaScript. -->
		<img src={photo} alt="" class="absolute inset-0 size-full rounded-full object-cover" />
	{/if}
</span>
