<script lang="ts">
	import { onMount, tick, type Snippet } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import Avatar from '#lib/components/ui/Avatar.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Notice from '#lib/components/ui/Notice.svelte';
	import { startFrame, type Frame } from '#lib/game/photo.ts';
	import PhotoFramer from './PhotoFramer.svelte';
	import { openPhoto, photoJpeg } from './photo-file.ts';

	type Props = {
		icon: string;
		/** The address of the photo in use. */
		photo: string | null;
		/** What the last save did, shown under the heading. */
		notice?: Snippet;
		/** The rest of the page, hidden while a photo is being framed. */
		children: Snippet;
	};
	let { icon, photo, notice, children }: Props = $props();

	let root: HTMLDivElement;
	let input = $state<HTMLInputElement>();
	/** Choosing a photo needs JavaScript, so its button only appears once there is some. */
	let ready = $state(false);
	onMount(() => (ready = true));

	/** The photo being framed. */
	let opened = $state.raw<HTMLCanvasElement | null>(null);
	let frame = $state.raw<Frame>({ x: 0, y: 0, zoom: 1 });
	let problem = $state('');
	let saving = false;

	const focus = async (selector: string) => {
		await tick();
		root.querySelector<HTMLElement>(selector)?.focus();
	};

	async function choose() {
		const file = input?.files?.[0];
		if (!file) return;
		problem = '';
		try {
			const canvas = await openPhoto(file);
			frame = startFrame(canvas);
			opened = canvas;
			await focus('canvas');
		} catch {
			problem = "This photo can't be opened here. Try a JPEG or PNG.";
		}
		// So choosing the same file again counts as a change.
		if (input) input.value = '';
	}

	function cancel() {
		opened = null;
		problem = '';
		void focus('[data-choose]');
	}

	const save: SubmitFunction = async ({ formData, cancel: stop }) => {
		if (saving || !opened) return stop();
		saving = true;
		problem = '';
		try {
			formData.set('photo', await photoJpeg(opened, frame), 'photo.jpg');
		} catch {
			saving = false;
			problem = "This photo can't be opened here. Try a JPEG or PNG.";
			return stop();
		}
		return async ({ result, update }) => {
			saving = false;
			// Stay here with the framing: the default would show an error page.
			if (result.type === 'error') problem = 'Not saved. Check your connection and try again.';
			else if (result.type === 'failure') problem = result.data?.errors?.photo ?? 'Not saved.';
			else {
				await update({ reset: false });
				opened = null;
				await focus('[role="status"]');
			}
		};
	};

	const remove: SubmitFunction =
		() =>
		async ({ update }) => {
			await update({ reset: false });
			await focus('[role="status"]');
		};

	const heading = 'text-xl font-extrabold';
</script>

<div bind:this={root} class="flex flex-col gap-4 p-5 md:p-6">
	{#if opened}
		<form
			method="POST"
			action="?/photo&section=avatar"
			enctype="multipart/form-data"
			class="flex flex-col gap-4"
			use:enhance={save}
		>
			<div>
				<h2 id="section-heading" class={heading}>Frame your photo</h2>
				<p class="mt-1 text-muted">Drag to move it, or tap a spot to center it.</p>
			</div>
			<PhotoFramer photo={opened} bind:frame />
			{#if problem}<Notice tone="error">{problem}</Notice>{/if}
			<div class="flex flex-wrap gap-3">
				<Button type="submit">Save photo</Button>
				<Button variant="secondary" onclick={cancel}>Cancel</Button>
			</div>
		</form>
	{:else}
		<h2 id="section-heading" class={heading}>Change avatar</h2>
		{@render notice?.()}
		{#if photo || ready}
			<div class="flex items-center gap-4">
				{#if photo}<Avatar {icon} {photo} size={72} />{/if}
				<div>
					<h3 class="font-extrabold">Your photo</h3>
					<p class="text-sm text-muted">Only people in your groups can see it.</p>
				</div>
			</div>
			{#if problem}<Notice tone="error">{problem}</Notice>{/if}
			<div class="flex flex-wrap gap-3">
				{#if ready}
					<Button data-choose onclick={() => input?.click()}>Choose a photo</Button>
					<input
						bind:this={input}
						type="file"
						accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
						aria-label="Photo file"
						class="hidden"
						onchange={choose}
					/>
				{/if}
				{#if photo}
					<form method="POST" action="?/removePhoto&section=avatar" use:enhance={remove}>
						<Button type="submit" variant="secondary">Remove photo</Button>
					</form>
				{/if}
			</div>
		{/if}
		{@render children()}
	{/if}
</div>
