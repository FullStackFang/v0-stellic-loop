import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Crossword } from '@/lib/games/crossword';
import { XwGame } from './xw-game';

// The class crossword's board (public/demo/mockups-class-crossword.html).
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
afterEach(cleanup);

// DAN across from the top left; ANA down through its A.
const PUZZLE: Crossword = {
  rows: 3, cols: 3,
  entries: [
    { n: 1, across: true, r: 0, c: 0, answer: 'DAN', clue: 'Owner at Ruiz Freight · based in Queens', name: 'Dan', face: '/animals/17.webp' },
    { n: 2, across: false, r: 0, c: 1, answer: 'ANA', clue: 'Brand director at Coach · based in Manhattan', name: 'Ana', face: '/animals/05.webp' },
  ],
};
const typeIn = (word: string) => { const box = screen.getByLabelText('Type a letter'); for (const ch of word) fireEvent.change(box, { target: { value: ch } }); };
const square = (r: number, c: number) => screen.getByRole('button', { name: `Square ${r + 1}, ${c + 1}` });

describe('the class crossword', () => {
  it('fills the name you are on, shows the face once it is right, and counts the day once every name is in', async () => {
    const done = vi.fn(async () => {});
    render(<XwGame puzzle={PUZZLE} done={done} />);
    expect(screen.getAllByText('Owner at Ruiz Freight · based in Queens').length).toBeGreaterThan(0);
    expect(screen.getAllByText('3 letters')).toHaveLength(2);
    typeIn('dan');
    expect([0, 1, 2].map(c => square(0, c).textContent)).toEqual(['1D', '2A', 'N']);
    expect(square(0, 0)).toHaveAttribute('data-ok');
    expect(screen.getByText('Dan')).toBeInTheDocument();
    expect(done).not.toHaveBeenCalled();
    // The full name moves on to the next name's first open square: ANA's second letter.
    await act(async () => typeIn('na'));
    expect(done).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/^Solved in \d+:\d\d$/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'See today' })).toBeInTheDocument();
  });

  it('turns to the other name when the square you are on is tapped again, and Reveal fills the name you are on', async () => {
    const done = vi.fn(async () => {});
    render(<XwGame puzzle={PUZZLE} done={done} />);
    fireEvent.click(square(0, 1));
    fireEvent.click(square(0, 1));
    expect(document.querySelector('.kg-xw-now')?.textContent).toContain('2 down');
    fireEvent.click(screen.getByRole('button', { name: 'Reveal this name' }));
    expect([0, 1, 2].map(r => square(r, 1).textContent?.replace(/^\d/, ''))).toEqual(['A', 'N', 'A']);
    expect(done).not.toHaveBeenCalled();
    fireEvent.click(square(0, 0));
    typeIn('d');
    // Backspace clears the square you are on; on an empty one it steps back and clears the one before.
    const box = screen.getByLabelText('Type a letter');
    fireEvent.keyDown(box, { key: 'Backspace' });
    expect(square(0, 1).textContent).toBe('2');
    fireEvent.keyDown(box, { key: 'Backspace' });
    expect(square(0, 0).textContent).toBe('1');
  });
});
