/** Visual state of a card square (spec §3.5). Computed by the game module from M2 on. */
export type SquareState =
	'empty' | 'inProgress' | 'complete' | 'held' | 'atRisk' | 'lost' | 'free' | 'buildNext';

/** A square's state alone counts toward lines, tiers and blackout when complete, held or at risk (§3.5). */
export function counts(state: SquareState): boolean {
	return state === 'complete' || state === 'free' || state === 'held' || state === 'atRisk';
}

/** What a screen reader says for a square or Today row: its name and state in words. */
export function squareLabel(name: string, state: SquareState, progress: number): string {
	if (state === 'free') return name;
	const words = {
		empty: 'not started',
		inProgress: `in progress, ${Math.round(progress * 100)}%`,
		complete: 'complete',
		held: 'protected',
		atRisk: 'at risk',
		lost: 'lost',
		buildNext: "build next month's card"
	};
	return `${name}: ${words[state]}`;
}
