import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { GameDeck } from '@/lib/people/close-game';

// Spec: openspec/changes/club-games-nyt (D4). The game's way comes from a seed made when the module loads, so each test
// loads it again until the way it is about turns up.

afterEach(() => { cleanup(); vi.useRealTimers(); });

const p = (id: string, name: string) => ({ id, name, first: name, face: '/animals/fox.webp', groups: [] });
const deck: GameDeck = { mode: 'member', me: p('m', 'Me'), people: ['Ann', 'Bo', 'Cy', 'Di', 'Ed', 'Flo'].map((n, i) => p(`p${i}`, n)), groups: [], known: [], possible: 6 };

async function until(shows: () => boolean, save = vi.fn(async () => {})) {
  for (let i = 0; i < 40; i++) {
    vi.resetModules();
    const { CloseGame } = await import('./game');
    render(<CloseGame deck={deck} save={save} />);
    if (shows()) return save;
    cleanup();
  }
  throw new Error('That way never came up');
}

describe('Who’s close on the board', () => {
  it('pick the closest saves only the last pick, on Submit', async () => {
    const save = await until(() => !!screen.queryByRole('button', { name: 'Submit' }) && !!screen.queryByText(/closest to\?/));
    expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled();
    const tiles = screen.getAllByRole('button', { pressed: false }).filter(b => b.classList.contains('cg-tile'));
    vi.useFakeTimers();
    fireEvent.click(tiles[0]); fireEvent.click(tiles[1]);
    expect(tiles[1]).toHaveAttribute('aria-pressed', 'true');
    expect(tiles[0]).toHaveAttribute('aria-pressed', 'false');
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await act(async () => { vi.advanceTimersByTime(400); });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith('m', expect.any(String), 3);
  });

  it('Not sure saves nothing', async () => {
    const save = await until(() => !!screen.queryByRole('button', { name: 'Submit' }) && !!screen.queryByText(/closest to\?/));
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Not sure' }));
    await act(async () => { vi.advanceTimersByTime(400); });
    expect(save).not.toHaveBeenCalled();
  });

  it('way C is called “Who’s closer”', async () => {
    await until(() => !!screen.queryByText('Who’s closer'));
    expect(screen.getByText(/closer to\?/)).toBeInTheDocument();
  });
});
