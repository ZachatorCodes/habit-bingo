/** A stored photo is a square JPEG with sides of this many pixels. */
export const PHOTO_SIZE = 256;
/** The largest file kept for a photo. */
export const PHOTO_MAX_BYTES = 102_400;
export const MAX_ZOOM = 4;

export type PhotoSize = { width: number; height: number };
/** What sits under the circle: its center in photo pixels, and how far it is zoomed in. */
export type Frame = { x: number; y: number; zoom: number };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** The side of the square under the circle. At zoom 1 it is the photo's shorter side. */
const sideOf = (size: PhotoSize, zoom: number) => Math.min(size.width, size.height) / zoom;

/** The nearest frame that keeps the circle full. */
function fit(size: PhotoSize, { x, y, zoom: asked }: Frame): Frame {
	const zoom = clamp(asked, 1, MAX_ZOOM);
	const half = sideOf(size, zoom) / 2;
	return {
		x: clamp(x, half, size.width - half),
		y: clamp(y, half, size.height - half),
		zoom
	};
}

export const startFrame = ({ width, height }: PhotoSize): Frame => ({
	x: width / 2,
	y: height / 2,
	zoom: 1
});

export const moveFrame = (size: PhotoSize, frame: Frame, dx: number, dy: number): Frame =>
	fit(size, { ...frame, x: frame.x + dx, y: frame.y + dy });

export const zoomFrame = (size: PhotoSize, frame: Frame, zoom: number): Frame =>
	fit(size, { ...frame, zoom });

/** The square to cut out: its top left corner and side, in photo pixels. */
export function cropOf(size: PhotoSize, frame: Frame): { x: number; y: number; side: number } {
	const side = sideOf(size, frame.zoom);
	return { x: frame.x - side / 2, y: frame.y - side / 2, side };
}
