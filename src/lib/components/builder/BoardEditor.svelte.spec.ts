import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import BoardEditor from './BoardEditor.svelte';

const squares = Array.from({ length: 9 }, (_, position) => {
	if (position === 4) return null;
	const habit =
		position === 8
			? null
			: ({
					id: `h${position}`,
					icon: 'bicycle',
					name: `Habit ${position}`,
					category: 'fitness'
				} as const);
	return { position, ref: `${position}:${habit?.id ?? ''}`, habit };
});
const setup = (selected: number | null) => {
	const onchoose = vi.fn();
	const save = vi.fn(({ cancel }: { cancel: () => void }) => cancel());
	render(BoardEditor, { size: 3, squares, selected, onchoose, save });
	return { onchoose, save };
};

describe('BoardEditor', () => {
	it('has a button for every square but the center', async () => {
		setup(null);
		await expect.element(page.getByRole('button', { name: 'Habit 0' })).toBeInTheDocument();
		expect(page.getByRole('button').elements()).toHaveLength(8);
		await expect.element(page.getByRole('button', { name: 'Pick a habit' })).toBeInTheDocument();
	});

	it('chooses a square, and lets go of it again', async () => {
		const { onchoose, save } = setup(null);
		await page.getByRole('button', { name: 'Habit 2' }).click();
		expect(onchoose).toHaveBeenCalledWith(2);
		expect(save).not.toHaveBeenCalled();
	});

	it('marks the chosen square and swaps it with the next one', async () => {
		const { onchoose, save } = setup(2);
		const chosen = page.getByRole('button', { name: 'Habit 2' });
		await expect.element(chosen).toHaveAttribute('aria-pressed', 'true');
		await page.getByRole('button', { name: 'Habit 7' }).click();
		expect(save).toHaveBeenCalledOnce();
		const { formData } = save.mock.calls[0][0] as unknown as { formData: FormData };
		expect(formData.get('from')).toBe('2:h2');
		expect(formData.get('to')).toBe('7:h7');
		await chosen.click();
		expect(onchoose).toHaveBeenCalledWith(null);
	});
});
