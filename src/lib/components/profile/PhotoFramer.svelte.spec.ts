import { page, userEvent } from 'vitest/browser';
import { beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { startFrame, type Frame } from '#lib/game/photo.ts';
import PhotoFramer from './PhotoFramer.svelte';

let frame: Frame;
let stage: HTMLElement;

beforeEach(async () => {
	const photo = document.createElement('canvas');
	photo.width = 800;
	photo.height = 400;
	frame = startFrame(photo);
	const { container } = await render(PhotoFramer, {
		photo,
		get frame() {
			return frame;
		},
		set frame(next) {
			frame = next;
		}
	});
	stage = container.querySelector('canvas')!;
	stage.setPointerCapture = () => {};
});

/** Pointer events at offsets from the middle of the stage. */
function pointer(type: string, dx: number, dy: number, pointerId = 1) {
	const box = stage.getBoundingClientRect();
	stage.dispatchEvent(
		new PointerEvent(type, {
			bubbles: true,
			pointerId,
			clientX: box.x + box.width / 2 + dx,
			clientY: box.y + box.height / 2 + dy
		})
	);
}

describe('PhotoFramer', () => {
	it('drags the photo under the circle', () => {
		pointer('pointerdown', 0, 0);
		pointer('pointermove', 40, 0);
		pointer('pointerup', 40, 0);
		expect(frame.x).toBeLessThan(400);
		const { x } = frame;
		pointer('pointermove', 80, 0);
		expect(frame.x).toBe(x);
	});

	it('centers a tapped spot', () => {
		pointer('pointerdown', 40, 0);
		pointer('pointerup', 41, 0);
		expect(frame.x).toBeGreaterThan(400);
	});

	it('ignores a right click', () => {
		const box = stage.getBoundingClientRect();
		for (const type of ['pointerdown', 'pointerup'])
			stage.dispatchEvent(
				new PointerEvent(type, {
					bubbles: true,
					pointerId: 1,
					button: 2,
					clientX: box.right - 40,
					clientY: box.y + 40
				})
			);
		expect(frame.x).toBe(400);
	});

	it('ignores a second finger', () => {
		pointer('pointerdown', 0, 0);
		pointer('pointerdown', 60, 0, 2);
		pointer('pointermove', 90, 0, 2);
		pointer('pointerup', 90, 0, 2);
		expect(frame.x).toBe(400);
		pointer('pointermove', 20, 0);
		expect(frame.x).toBeLessThan(400);
	});

	it('moves with the arrow keys and zooms with a slider', async () => {
		const zoom = page.getByRole('slider', { name: 'Zoom' });
		await expect.element(zoom).toHaveAttribute('min', '1');
		await expect.element(zoom).toHaveAttribute('max', '4');
		await zoom.fill('2');
		expect(frame.zoom).toBe(2);
		stage.focus();
		await userEvent.keyboard('{ArrowRight}{ArrowDown}');
		expect(frame.x).toBeGreaterThan(400);
		expect(frame.y).toBeGreaterThan(200);
		await userEvent.keyboard('{ArrowLeft}{ArrowUp}');
		expect(frame.x).toBeCloseTo(400);
		expect(frame.y).toBeCloseTo(200);
	});
});
