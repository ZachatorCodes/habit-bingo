import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '#lib/game/categories.ts';

// Text is WCAG AA 4.5:1; outlines, badges and control edges are 3:1 (WCAG 1.4.11).
const css = readFileSync('src/routes/layout.css', 'utf8');
const token = (name: string) => {
	const match = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`));
	if (!match) throw new Error(`no --color-${name}`);
	return match[1];
};
const luminance = (hex: string) => {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const c = parseInt(hex.slice(i, i + 2), 16) / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
};

/** A habit type's color: `fill`, `tint` or `edge`. */
const typeColor = (type: string, name: string) => {
	const block = css.match(new RegExp(`\\.type-${type} \\{([^}]*)\\}`))?.[1];
	const match = block?.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
	if (!match) throw new Error(`no --${name} for ${type}`);
	return match[1];
};

describe('base colors', () => {
	it.each([
		['ink', 'page'],
		['ink', 'surface'],
		['muted', 'page'],
		['muted', 'surface'],
		['surface', 'ink']
	])('%s text on %s meets 4.5:1', (fg, bg) =>
		expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5)
	);
	it.each(['page', 'surface'])('control edges on %s meet 3:1', (bg) =>
		expect(contrast(token('control'), token(bg))).toBeGreaterThanOrEqual(3)
	);
});

describe.each(CATEGORIES.map(({ id }) => id))('%s colors', (type) => {
	it.each(['fill', 'tint'])('ink text on the %s meets 4.5:1', (bg) =>
		expect(contrast(token('ink'), typeColor(type, bg))).toBeGreaterThanOrEqual(4.5)
	);
	it('the edge meets 3:1 on its tint and on the page', () => {
		const edge = typeColor(type, 'edge');
		expect(contrast(edge, typeColor(type, 'tint'))).toBeGreaterThanOrEqual(3);
		expect(contrast(edge, token('page'))).toBeGreaterThanOrEqual(3);
	});
});

describe('old colors', () => {
	const files = (readdirSync('src', { recursive: true, encoding: 'utf8' }) as string[])
		.filter((f) => /\.(svelte|ts|css)$/.test(f) && !f.endsWith('tokens.spec.ts'))
		.map((f) => join('src', f));
	const names =
		'cream|accent(?:-edge)?|earn(?:-edge|-shadow)?|protect(?:-edge|-shadow)?|risk(?:-edge|-shadow)?|lost|forest|leaf(?:-2)?|terracotta|earned-tile|protected-(?:tile|ring)|risk-tile|lost-ring';
	const old = new RegExp(
		`(?:\\b(?:bg|text|border|ring|outline|fill|stroke|shadow|from|to)|--color)-(?:${names})\\b(?!-)`
	);
	it('are used nowhere', () =>
		expect(files.filter((f) => old.test(readFileSync(f, 'utf8')))).toEqual([]));
});

it('no text is under 12px', () => {
	const small = (readdirSync('src', { recursive: true, encoding: 'utf8' }) as string[])
		.filter((f) => f.endsWith('.svelte'))
		.filter((f) => /text-\[(?:\d|1[01])(?:\.\d+)?px\]/.test(readFileSync(join('src', f), 'utf8')));
	expect(small).toEqual([]);
});
