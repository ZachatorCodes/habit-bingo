import { describe, expect, it } from 'vitest';
import { cropOf, moveFrame, startFrame, zoomFrame } from './photo.ts';

const size = { width: 400, height: 200 };

describe('framing a photo', () => {
	it('starts in the middle with the largest square that fits', () => {
		expect(startFrame(size)).toEqual({ x: 200, y: 100, zoom: 1 });
		expect(cropOf(size, startFrame(size))).toEqual({ x: 100, y: 0, side: 200 });
		expect(cropOf(size, { x: 50, y: 50, zoom: 2 })).toEqual({ x: 0, y: 0, side: 100 });
	});

	it('never moves past the edge of the photo', () => {
		expect(moveFrame(size, startFrame(size), 999, 50)).toEqual({ x: 300, y: 100, zoom: 1 });
		expect(moveFrame(size, startFrame(size), -999, 0)).toEqual({ x: 100, y: 100, zoom: 1 });
		expect(moveFrame(size, { x: 200, y: 100, zoom: 2 }, 10, -20)).toEqual({
			x: 210,
			y: 80,
			zoom: 2
		});
	});

	it('zooms from 1 to 4 times, and stays full when zooming back out near a corner', () => {
		expect(zoomFrame(size, startFrame(size), 9).zoom).toBe(4);
		expect(zoomFrame(size, startFrame(size), 0).zoom).toBe(1);
		expect(zoomFrame(size, { x: 375, y: 25, zoom: 4 }, 1)).toEqual({ x: 300, y: 100, zoom: 1 });
	});
});
