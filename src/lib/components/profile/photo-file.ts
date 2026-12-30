import { cropOf, MAX_ZOOM, PHOTO_MAX_BYTES, PHOTO_SIZE, type Frame } from '#lib/game/photo.ts';

/** Enough detail for the closest zoom, without holding a whole camera photo in memory. */
const SHORT_SIDE = PHOTO_SIZE * MAX_ZOOM;
/** Phones refuse to draw canvases much larger than this. */
const LONG_SIDE = 4096;

/** Opens a picture the right way up, on white. Rejects when this browser can't read the file. */
export async function openPhoto(file: Blob): Promise<HTMLCanvasElement> {
	const image = await createImageBitmap(file);
	const { width, height } = image;
	const scale = Math.min(
		1,
		SHORT_SIDE / Math.min(width, height),
		LONG_SIDE / Math.max(width, height)
	);
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(width * scale));
	canvas.height = Math.max(1, Math.round(height * scale));
	const context = canvas.getContext('2d')!;
	context.fillStyle = 'white';
	context.fillRect(0, 0, canvas.width, canvas.height);
	context.imageSmoothingQuality = 'high';
	context.drawImage(image, 0, 0, canvas.width, canvas.height);
	image.close();
	return canvas;
}

/** The framed square as a JPEG that the server accepts. */
export async function photoJpeg(photo: HTMLCanvasElement, frame: Frame): Promise<Blob> {
	const { x, y, side } = cropOf(photo, frame);
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = PHOTO_SIZE;
	const context = canvas.getContext('2d')!;
	context.imageSmoothingQuality = 'high';
	context.drawImage(photo, x, y, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
	for (const quality of [0.9, 0.8, 0.6, 0.4]) {
		const jpeg = await new Promise<Blob | null>((done) =>
			canvas.toBlob(done, 'image/jpeg', quality)
		);
		if (jpeg && jpeg.size <= PHOTO_MAX_BYTES) return jpeg;
	}
	throw new Error('The photo could not be made small enough.');
}
