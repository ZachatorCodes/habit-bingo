<script lang="ts">
	import { cropOf, MAX_ZOOM, moveFrame, zoomFrame, type Frame } from '#lib/game/photo.ts';

	type Props = { photo: HTMLCanvasElement; frame: Frame };
	let { photo, frame = $bindable() }: Props = $props();

	const id = $props.id();
	/** The stage's own pixels: sharp on a phone at its largest, 320 CSS pixels. */
	const STAGE = 960;
	/** The circle's share of the stage; the rest shows what is being left out. */
	const CIRCLE = 0.9;
	/** A press that moves less than this, in CSS pixels, is a tap. */
	const TAP = 5;

	let stage: HTMLCanvasElement;
	let press: { id: number; x: number; y: number; moved: number } | null = null;

	$effect(() => {
		const { side } = cropOf(photo, frame);
		const scale = (STAGE * CIRCLE) / side;
		const context = stage.getContext('2d')!;
		context.clearRect(0, 0, STAGE, STAGE);
		context.drawImage(
			photo,
			STAGE / 2 - frame.x * scale,
			STAGE / 2 - frame.y * scale,
			photo.width * scale,
			photo.height * scale
		);
	});

	/** Photo pixels in one CSS pixel. */
	const perPixel = () => cropOf(photo, frame).side / (stage.getBoundingClientRect().width * CIRCLE);

	function down(event: PointerEvent) {
		// One finger at a time, so a second one can't make the photo jump.
		if (press || event.button !== 0) return;
		stage.setPointerCapture(event.pointerId);
		press = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: 0 };
	}

	function move(event: PointerEvent) {
		if (press?.id !== event.pointerId) return;
		const dx = event.clientX - press.x;
		const dy = event.clientY - press.y;
		press = {
			...press,
			x: event.clientX,
			y: event.clientY,
			moved: press.moved + Math.hypot(dx, dy)
		};
		frame = moveFrame(photo, frame, -dx * perPixel(), -dy * perPixel());
	}

	function up(event: PointerEvent) {
		if (press?.id !== event.pointerId) return;
		const tapped = press.moved < TAP;
		press = null;
		if (!tapped) return;
		const box = stage.getBoundingClientRect();
		frame = moveFrame(
			photo,
			frame,
			(event.clientX - box.x - box.width / 2) * perPixel(),
			(event.clientY - box.y - box.height / 2) * perPixel()
		);
	}

	const ARROWS: Partial<Record<string, [number, number]>> = {
		ArrowLeft: [-1, 0],
		ArrowRight: [1, 0],
		ArrowUp: [0, -1],
		ArrowDown: [0, 1]
	};

	function key(event: KeyboardEvent) {
		const arrow = ARROWS[event.key];
		if (!arrow) return;
		event.preventDefault();
		const step = cropOf(photo, frame).side / 20;
		frame = moveFrame(photo, frame, arrow[0] * step, arrow[1] * step);
	}
</script>

<div
	class="relative mx-auto aspect-square w-full max-w-80 overflow-hidden rounded-tile bg-ink focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ink"
>
	<canvas
		bind:this={stage}
		width={STAGE}
		height={STAGE}
		tabindex="0"
		role="application"
		aria-label="Your photo inside a circle. Arrow keys move it."
		class="size-full cursor-grab touch-none outline-none active:cursor-grabbing"
		onpointerdown={down}
		onpointermove={move}
		onpointerup={up}
		onpointercancel={() => (press = null)}
		onkeydown={key}
	></canvas>
	<span
		aria-hidden="true"
		class="pointer-events-none absolute inset-[5%] rounded-full border-3 border-surface shadow-[0_0_0_999px_color-mix(in_srgb,var(--color-ink)_60%,transparent)]"
	></span>
</div>
<div class="flex items-center gap-3">
	<label for="{id}-zoom" class="font-extrabold">Zoom</label>
	<input
		id="{id}-zoom"
		type="range"
		min="1"
		max={MAX_ZOOM}
		step="0.05"
		value={frame.zoom}
		aria-valuetext="{frame.zoom.toFixed(2)} times"
		oninput={(event) => (frame = zoomFrame(photo, frame, Number(event.currentTarget.value)))}
		class="h-11 min-w-0 flex-1 accent-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
	/>
</div>
