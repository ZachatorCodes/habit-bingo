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
		/** The page's last form result, and what it did, shown under the heading. */
		result: unknown;
		notice?: Snippet;
		/** The rest of the page, hidden while a photo is being framed. */
		children: Snippet;
	};
	let { icon, photo, result: last, notice, children }: Props = $props();

	/** Null once the person has gone to another section, even while a save is running. */
	let root = $state<HTMLDivElement | null>(null);
	let input = $state<HTMLInputElement>();
	/** Choosing a photo needs JavaScript, so its button only appears once there is some. */
	let ready = $state(false);
	onMount(() => (ready = true));

	/** The photo being framed. */
	let opened = $state.raw<HTMLCanvasElement | null>(null);
	let frame = $state.raw<Frame>({ x: 0, y: 0, zoom: 1 });
	let problem = $state('');
	let saving = $state(false);
	let opening = $state(false);
	/** Counts choices, so only the latest file is framed however long each takes to open. */
	let choices = 0;
	/** The result on show when a photo was last chosen: old news from then on. */
	let seen = $state.raw<unknown>(null);

	const UNREADABLE = "This photo can't be opened here. Try a JPEG or PNG.";
	const UNSAVED = 'Not saved. Check your connection and try again.';

	const focus = async (selector: string) => {
		await tick();
		root?.querySelector<HTMLElement>(selector)?.focus();
	};

	async function choose() {
		const file = input?.files?.[0];
		if (!file) return;
		const choice = ++choices;
		problem = '';
		seen = last;
		opening = true;
		// So choosing the same file again counts as a change.
		if (input) input.value = '';
		try {
			const canvas = await openPhoto(file);
			if (choice !== choices) return;
			opening = false;
			frame = startFrame(canvas);
			opened = canvas;
			await focus('canvas');
		} catch {
			if (choice !== choices) return;
			opening = false;
			problem = UNREADABLE;
		}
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
			problem = UNREADABLE;
			return stop();
		}
		return async ({ result, update }) => {
			saving = false;
			// Stay here with the framing: the default would show an error page.
			if (result.type === 'error') problem = UNSAVED;
			else if (result.type === 'failure') problem = result.data?.errors?.photo ?? 'Not saved.';
			else {
				// Someone who has gone to another section stays there.
				await update({ reset: false, refreshAll: true, navigate: root !== null });
				opened = null;
				await focus('[role="status"]');
			}
		};
	};

	const remove: SubmitFunction =
		() =>
		async ({ result, update }) => {
			if (result.type === 'error') {
				problem = UNSAVED;
				return;
			}
			await update({ reset: false });
			await focus('[role="status"]');
		};

	const heading = 'text-xl font-extrabold';
</script>

<!-- Any new submit makes an old problem old news. -->
<div bind:this={root} onsubmitcapture={() => (problem = '')} class="flex flex-col gap-4 p-5 md:p-6">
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
				<Button type="submit">{saving ? 'Saving…' : 'Save photo'}</Button>
				<!-- The photo may already be stored, so a save can't be taken back halfway. -->
				<Button variant="secondary" disabled={saving} class="disabled:opacity-60" onclick={cancel}>
					Cancel
				</Button>
			</div>
		</form>
	{:else}
		<h2 id="section-heading" class={heading}>Change avatar</h2>
		{#if last !== seen}{@render notice?.()}{/if}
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
					<Button data-choose onclick={() => input?.click()}>
						{opening ? 'Opening…' : 'Choose a photo'}
					</Button>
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
