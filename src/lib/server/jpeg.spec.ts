import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { jpegSize } from './jpeg.ts';

const picture = (width = 256, height = 256) =>
	sharp({ create: { width, height, channels: 3, background: 'tomato' } });

describe('jpegSize', () => {
	it('reads the width and height of baseline and progressive JPEGs', async () => {
		expect(jpegSize(await picture().jpeg().toBuffer())).toEqual({ width: 256, height: 256 });
		expect(jpegSize(await picture(300, 20).jpeg({ progressive: true }).toBuffer())).toEqual({
			width: 300,
			height: 20
		});
	});

	it('gives null for anything that is not a whole JPEG header', async () => {
		const jpeg = await picture().jpeg().toBuffer();
		const claims = new Uint8Array([
			0xff,
			0xd8,
			0xff,
			...new TextEncoder().encode('<html>'.repeat(9))
		]);
		// A segment that says it has no length must not loop forever.
		const stuck = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, ...new Array<number>(20).fill(0)]);
		for (const bytes of [
			await picture().png().toBuffer(),
			claims,
			stuck,
			new Uint8Array(),
			jpeg.subarray(0, 40)
		])
			expect(jpegSize(bytes)).toBeNull();
	});
});
