import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { GameDeck } from '@/lib/people/close-game';

// Spec: openspec/changes/club-games-nyt (D4). The game's way comes from a seed made when the module loads, so each test
// loads it again until the way it is about turns up.

afterEach(() => { cleanup(); vi.useRealTimers(); });

const p = (id: string, name: string) => ({ id, name, first: name, face: '/animals/fox.webp', groups: [] });
const deck: GameDeck = { mode: 'member', me: p('m', 'Me'), people: ['Ann', 'Bo', 'Cy', 'Di', 'Ed', 'Flo'].map((n, i) => p(`p${i}`, n)), groups: [], known: [], recent: [], possible: 6 };

async function until(shows: () => boolean, save = vi.fn(async () => {}), with_: GameDeck = deck) {
  for (let i = 0; i < 40; i++) {
    vi.resetModules();
    const { CloseGame } = await import('./game');
    render(<CloseGame deck={with_} save={save} />);
    if (shows()) return save;
    cleanup();
  }
  throw new Error('That way never came up');
}

describe('Who’s close on the board', () => {
  it('pick the closest: a tap is the answer, saved as Close at once; no Submit', async () => {
    const save = await until(() => !!screen.queryByText(/closest to\?/));
    expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull();
    const tiles = screen.getAllByRole('button', { pressed: false }).filter(b => b.classList.contains('cg-tile'));
    vi.useFakeTimers();
    fireEvent.click(tiles[1]);
    expect(tiles[1]).toHaveAttribute('aria-pressed', 'true');
    await act(async () => { vi.advanceTimersByTime(400); });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith('m', expect.any(String), 3);
  });

  it('brings answered classmates back to confirm when every pair is recent, never “been through everyone”', async () => {
    const all = deck.people.map(x => ['m', x.id].sort().join('.'));
    await until(() => screen.queryAllByText(/closest to\?|closer to\?|are…|How close/).length > 0, undefined, { ...deck, known: all, recent: all });
    expect(screen.queryByText(/been through everyone/)).toBeNull();
  });

  it('Not sure saves nothing', async () => {
    const save = await until(() => !!screen.queryByText(/closest to\?/));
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
