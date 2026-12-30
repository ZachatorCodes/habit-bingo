/** A JPEG's width and height from its header, or null when the bytes don't hold one. */
export function jpegSize(bytes: Uint8Array): { width: number; height: number } | null {
	if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
	const u16 = (at: number) => (bytes[at] << 8) | bytes[at + 1];
	// Segments: ff, marker, two length bytes (which count themselves), contents.
	for (let at = 2; at + 9 <= bytes.length;) {
		if (bytes[at] !== 0xff) return null;
		const marker = bytes[at + 1];
		const length = u16(at + 2);
		if (length < 2) return null;
		// c0 to cf start a frame, except c4, c8 and cc, which are tables and extensions.
		if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
			return { height: u16(at + 5), width: u16(at + 7) };
		at += 2 + length;
	}
	return null;
}
