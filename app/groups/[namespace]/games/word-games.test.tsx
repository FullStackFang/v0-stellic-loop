import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { Bee, Four, Strands, TeamRound } from '@/lib/games/word-games';
import { BeeGame, FoursGame, StrandsGame, TeamGame } from './word-games';

// The four word games' boards (public/demo/mockups-games-ideas.html).
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
afterEach(cleanup);

const who = (name: string, role: string, n: string) => ({ name, role, face: `/animals/${n}.webp` });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('Class Bee', () => {
  const BEE: Bee = { mid: 'A', ring: ['M', 'O', 'R', 'N', 'I', 'L'], names: [{ word: 'OMAR', people: [who('Omar', 'CEO at Ledger', '05')] }, { word: 'NINA', people: [who('Nina', 'Founder at Glow', '08')] }] };
  it('finds a classmate from the letters, says why a word is not one, and counts the day once all are found', async () => {
    const done = vi.fn(async () => {});
    render(<BeeGame bee={BEE} done={done} />);
    for (const ch of 'MOM') press(ch);
    press('Enter');
    expect(screen.getByText('Use the middle letter')).toBeInTheDocument();
    for (const ch of 'OMAR') press(ch);
    press('Enter');
    expect(screen.getByText('CEO at Ledger')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 classmates')).toBeInTheDocument();
    expect(done).not.toHaveBeenCalled();
    for (const ch of 'NINA') fireEvent.keyDown(window, { key: ch.toLowerCase() });
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(done).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Every classmate found')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'See today' })).toBeInTheDocument();
  });
  it('shows the rest when you stop, and that counts the day', () => {
    const done = vi.fn(async () => {});
    render(<BeeGame bee={BEE} done={done} />);
    press('Show the rest');
    expect(done).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Founder at Glow')).toBeInTheDocument();
    expect(screen.getByText('0 of 2 found')).toBeInTheDocument();
  });
});

describe('Class Strands', () => {
  // A 2 x 6 board: DAN and LEO across the top, the theme QUEENS along the bottom.
  const S: Strands = {
    cols: 6, rows: 2, letters: [['D', 'A', 'N', 'L', 'E', 'O'], ['Q', 'U', 'E', 'E', 'N', 'S']], hint: 'Where the airports are', theme: 'QUEENS',
    strands: [
      { word: 'DAN', cells: [[0, 0], [0, 1], [0, 2]], theme: false, who: who('Dan', 'Owner at Ruiz Freight', '17') },
      { word: 'LEO', cells: [[0, 3], [0, 4], [0, 5]], theme: false, who: who('Leo', 'Founder at Pitch', '33') },
      { word: 'QUEENS', cells: [[1, 0], [1, 1], [1, 2], [1, 3], [1, 4], [1, 5]], theme: true, who: null },
    ],
  };
  const tap = (r: number, c: number) => fireEvent.click(screen.getByRole('button', { name: new RegExp(`row ${r + 1}, column ${c + 1}$`) }));
  it('takes a name traced through touching letters, shows who it is, and counts the day once every strand is found', () => {
    const done = vi.fn(async () => {});
    render(<StrandsGame strands={S} line="They all live in Queens" done={done} />);
    expect(screen.getByText('Where the airports are')).toBeInTheDocument();
    tap(0, 0); tap(0, 1); tap(1, 2); press('Enter');
    expect(screen.getByText('Not today’s')).toBeInTheDocument();
    tap(0, 0); tap(0, 1); tap(0, 2); press('Enter');
    expect(screen.getByText('Owner at Ruiz Freight')).toBeInTheDocument();
    tap(0, 3); tap(0, 4); tap(0, 5); press('Enter');
    for (let c = 0; c < 6; c++) tap(1, c);
    press('Enter');
    expect(done).toHaveBeenCalledTimes(1);
    expect(screen.getByText('They all live in Queens')).toBeInTheDocument();
  });
});

describe('Fours', () => {
  const p = (name: string, n: string) => ({ ...who(name, '', n), word: name.toUpperCase() });
  const FOURS: Four[] = [
    { key: 'Founders', label: 'Run their own company', people: [p('Omar', '01'), p('Dan', '02'), p('Nina', '03'), p('Leo', '04')] },
    { key: 'Brooklyn', label: 'Live in Brooklyn', people: [p('Tamir', '05'), p('June', '06'), p('Ella', '07'), p('Sara', '08')] },
    { key: 'Money', label: 'Work in finance', people: [p('Raj', '09'), p('Sam', '10'), p('Kofi', '11'), p('Nora', '12')] },
    { key: 'Health', label: 'Work in health', people: [p('Mona', '13'), p('Yuki', '14'), p('Lena', '15'), p('Eve', '16')] },
  ];
  it('turns four that belong together into their group, says one away, and shows every group after four mistakes', () => {
    const done = vi.fn(async () => {});
    render(<FoursGame fours={FOURS} done={done} />);
    for (const n of ['Omar', 'Dan', 'Nina', 'Leo']) press(n);
    press('Submit');
    expect(screen.getByText('Run their own company')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Omar' })).toBeNull();
    for (let i = 0; i < 4; i++) {
      for (const n of ['Tamir', 'June', 'Ella', 'Raj']) press(n);
      press('Submit');
      if (i === 0) expect(screen.getByText('One away')).toBeInTheDocument();
      if (i < 3) press('Deselect');
    }
    expect(done).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Work in health')).toBeInTheDocument();
    expect(screen.getByText('1 of 4 groups')).toBeInTheDocument();
  });
});

describe('Team guesser', () => {
  const R = (name: string, team: TeamRound['team']): TeamRound => ({ who: who(name, 'Role', '01'), team, options: ['Money', 'Health', 'Builders', 'Founders'], mates: [who('Mate', 'Role', '02')] });
  it('shows who else is on the team after a guess, and counts the day after the fifth', () => {
    const done = vi.fn(async () => {});
    render(<TeamGame rounds={[R('Yuki', 'Health'), R('Amir', 'Money'), R('Liam', 'Builders'), R('Omar', 'Founders'), R('Raj', 'Money')]} done={done} />);
    expect(screen.getByText('Classmate 1 of 5')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Money/ }));
    expect(within(screen.getByRole('button', { name: /^Health/ })).getByText(/Also Mate/)).toBeInTheDocument();
    for (let i = 0; i < 4; i++) {
      press('Next');
      fireEvent.click(screen.getByRole('button', { name: /^Money/ }));
    }
    expect(done).not.toHaveBeenCalled();
    press('See how you did');
    expect(done).toHaveBeenCalledTimes(1);
    expect(screen.getByText('2 of 5 right')).toBeInTheDocument();
  });
});
