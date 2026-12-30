// Random picks for a card, spread across categories (Surprise me and Fill the rest).
import type { CategoryId } from './categories.ts';

type Choice = { id: string; category: CategoryId };

/** One of `choices` from the categories with the fewest squares in `onBoard`; null without choices. */
export function surpriseHabit(
	choices: readonly Choice[],
	onBoard: readonly CategoryId[],
	random: () => number
): string | null {
	const used = (category: CategoryId) => onBoard.filter((c) => c === category).length;
	const fewest = Math.min(...choices.map((choice) => used(choice.category)));
	const rare = choices.filter((choice) => used(choice.category) === fewest);
	return rare[Math.floor(random() * rare.length)]?.id ?? null;
}

/**
 * Fills a card up to `need` habits: every pick first, then the library, then starters. `short` is how
 * many are still missing once both run out.
 */
export function fillRest(input: {
	need: number;
	picked: readonly Choice[];
	library: readonly Choice[];
	starters: readonly Choice[];
	random: () => number;
}): { habitIds: string[]; starterIds: string[]; short: number } {
	const { need, picked, library, starters, random } = input;
	const chosen = [...picked];
	const draw = (from: readonly Choice[]) => {
		const drawn: string[] = [];
		while (chosen.length < need) {
			const left = from.filter((choice) => !chosen.some((c) => c.id === choice.id));
			const id = surpriseHabit(
				left,
				chosen.map((c) => c.category),
				random
			);
			if (id === null) break;
			chosen.push(left.find((choice) => choice.id === id)!);
			drawn.push(id);
		}
		return drawn;
	};
	const habitIds = [...picked.map((choice) => choice.id), ...draw(library)];
	const starterIds = draw(starters);
	return { habitIds, starterIds, short: Math.max(0, need - chosen.length) };
}
