import { expect, it } from 'vitest';
import { squareLabel } from './square-state.ts';

it.each([
	['empty', 0, 'Water: not started'],
	['inProgress', 0.624, 'Water: in progress, 62%'],
	['complete', 1, 'Water: complete'],
	['held', 0.5, 'Water: protected'],
	['atRisk', 0, 'Water: at risk'],
	['lost', 0, 'Water: lost'],
	['free', 0, 'Water'],
	['buildNext', 0, "Water: build next month's card"]
] as const)('%s is said in words', (state, progress, label) =>
	expect(squareLabel('Water', state, progress)).toBe(label)
);
