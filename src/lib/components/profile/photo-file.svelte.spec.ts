import { describe, expect, it } from 'vitest';
import { PHOTO_MAX_BYTES, startFrame } from '#lib/game/photo.ts';
import { openPhoto, photoJpeg } from './photo-file.ts';

/** A PNG of this size, see-through unless a color is given. */
async function png(width: number, height: number, color?: string): Promise<Blob> {
	const canvas = new OffscreenCanvas(width, height);
	const context = canvas.getContext('2d')!;
	if (color) {
		context.fillStyle = color;
		context.fillRect(0, 0, width, height);
	}
	return canvas.convertToBlob();
}

async function saved(file: Blob) {
	const photo = await openPhoto(file);
	const jpeg = await photoJpeg(photo, startFrame(photo));
	const image = await createImageBitmap(jpeg);
	const canvas = new OffscreenCanvas(image.width, image.height);
	const context = canvas.getContext('2d')!;
	context.drawImage(image, 0, 0);
	return { jpeg, image, corner: [...context.getImageData(2, 2, 1, 1).data] };
}

describe('photo files', () => {
	it('any shape or size becomes a small square JPEG', async () => {
		for (const [width, height] of [
			[4000, 100],
			[100, 5000],
			[10, 10]
		]) {
			const { jpeg, image } = await saved(await png(width, height, 'tomato'));
			expect(jpeg.type).toBe('image/jpeg');
			expect(jpeg.size).toBeLessThanOrEqual(PHOTO_MAX_BYTES);
			expect([image.width, image.height]).toEqual([256, 256]);
		}
	});

	it('see-through areas become white', async () => {
		expect((await saved(await png(300, 300))).corner).toEqual([255, 255, 255, 255]);
	});

	it('refuses a file that is not a picture', async () => {
		await expect(openPhoto(new Blob(['hello'], { type: 'image/png' }))).rejects.toThrow();
	});
});
