import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '#lib/game/categories.ts';
import {
	AVATAR_ICONS,
	CATEGORY_ICON,
	DEFAULT_AVATAR_ICON,
	FALLBACK_ICON,
	ICONS,
	avatarType,
	isIconName,
	isPickableIcon
} from '#lib/game/icons.ts';

describe('icon registry', () => {
	it('every category offers 14 pickable icons (two rows of seven)', () => {
		for (const c of CATEGORIES)
			expect(
				ICONS.filter((i) => i.group === c.id && isPickableIcon(i.name)).map((i) => i.name),
				c.id
			).toHaveLength(14);
	});
	it('the money category reads Finance', () => {
		expect(CATEGORIES.find((c) => c.id === 'money')?.label).toBe('Finance');
	});
	it('has about 60 unique icons, every group a real category', () => {
		expect(ICONS.length).toBeGreaterThanOrEqual(54);
		expect(new Set(ICONS.map((i) => i.name)).size).toBe(ICONS.length);
		for (const icon of ICONS) expect(CATEGORIES.map((c) => c.id)).toContain(icon.group);
	});
	it('each category icon matches CATEGORY_ICON', () => {
		for (const c of CATEGORIES) expect(c.icon).toBe(CATEGORY_ICON[c.id]);
	});
	it('isIconName accepts curated names only', () => {
		expect(isIconName('book-open')).toBe(true);
		expect(isIconName('BookOpen')).toBe(false);
		expect(isIconName('')).toBe(false);
		expect(isIconName('<svg>')).toBe(false);
	});
	it('isPickableIcon rejects UI-only icons', () => {
		expect(isPickableIcon('book-open')).toBe(true);
		for (const n of ['lock', 'check-circle', 'prohibit', 'archive', 'arrow-counter-clockwise'])
			expect(isPickableIcon(n)).toBe(false);
	});
	it('category, avatar, fallback and default icons are all curated', () => {
		expect(AVATAR_ICONS).toHaveLength(24);
		for (const n of [
			...Object.values(CATEGORY_ICON),
			...AVATAR_ICONS,
			FALLBACK_ICON,
			DEFAULT_AVATAR_ICON
		])
			expect(isIconName(n)).toBe(true);
	});
	it('every avatar has a color of its own type: eight colors, three avatars each, never gray', () => {
		const uses: Record<string, number> = {};
		for (const icon of AVATAR_ICONS) uses[avatarType(icon)] = (uses[avatarType(icon)] ?? 0) + 1;
		expect(uses).toEqual({
			learning: 3,
			mind: 3,
			fitness: 3,
			social: 3,
			home: 3,
			health: 3,
			creative: 3,
			money: 3
		});
		expect(avatarType('cat')).toBe('mind');
		expect(avatarType('not-an-avatar')).toBe('learning');
	});
});
