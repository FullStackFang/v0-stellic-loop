import type { Q } from '@/lib/db';
import { placedContacts } from '@/lib/people/contacts';
import { TEAMS, classmatesOf, shuffled, type Area, type Classmate, type Team } from './class-facts';
import { seeded } from './crossword';
import type { Club } from './store';

// The day's Class Bee, Class Strands, Fours and Team guesser (public/demo/mockups-games-ideas.html), each drawn from the
// class list with a seed of the club, the day and the game: the same puzzles for the whole class on a day. Each is null
// when the list cannot make one.

/** A classmate as a puzzle shows them once found: face, first name, who they are. */
export type Shown = Pick<Classmate, 'name' | 'face' | 'role'>;
const shown = (c: Classmate): Shown => ({ name: c.name, face: c.face, role: c.role });

// ---- Class Bee: seven letters, every name uses the middle one. ----

export type Bee = { mid: string; ring: string[]; names: { word: string; people: Shown[] }[] };
const BEE_FEWEST = 4;

/** The day's letters: of every seven-letter set two names make, one holding the most names it can (four at least). */
export function beeOf(class_: Classmate[], seed: string): Bee | null {
  const words = [...new Set(class_.map(c => c.word))];
  const fits = (letters: Set<string>, mid: string) => words.filter(w => w.includes(mid) && [...w].every(ch => letters.has(ch)));
  const options: { letters: string[]; mid: string; n: number }[] = [];
  const seen = new Set<string>();
  for (const a of words) for (const b of words) {
    const letters = new Set([...a, ...b]);
    if (letters.size !== 7) continue;
    const key = [...letters].sort().join('');
    if (seen.has(key)) continue;
    seen.add(key);
    for (const mid of letters) { const n = fits(letters, mid).length; if (n >= BEE_FEWEST) options.push({ letters: [...letters].sort(), mid, n }); }
  }
  if (!options.length) return null;
  // The richer sets come up more often, but not only the richest: each day's is drawn from the top half.
  options.sort((x, y) => y.n - x.n || x.letters.join('').localeCompare(y.letters.join('')) || x.mid.localeCompare(y.mid));
  const rand = seeded(seed), pick = options[Math.floor(rand() * Math.max(1, Math.ceil(options.length / 2)))];
  const letters = new Set(pick.letters);
  return {
    mid: pick.mid, ring: shuffled(pick.letters.filter(ch => ch !== pick.mid), rand),
    names: fits(letters, pick.mid).sort().map(word => ({ word, people: class_.filter(c => c.word === word).map(shown) })),
  };
}

// ---- Class Strands: a board of letters hiding classmates who share a theme, every letter used. ----

export type Strand = { word: string; cells: [number, number][]; theme: boolean; who: Shown | null };
export type Strands = { cols: number; rows: number; letters: string[][]; hint: string; theme: string; strands: Strand[] };
const COLS = 6, ROWS = [5, 6, 7, 8];

const THEMES: Record<Team | Area, { word: string; hint: string; line: string }> = {
  Money: { word: 'MONEY', hint: 'Follow the money', line: 'They work in finance' },
  Health: { word: 'HEALTH', hint: 'Keeping people well', line: 'They work in health' },
  Builders: { word: 'BUILDERS', hint: 'They ship things', line: 'They build tech' },
  Advisers: { word: 'ADVISERS', hint: 'Paid for their advice', line: 'They consult or advise' },
  Makers: { word: 'MAKERS', hint: 'Brands and stories', line: 'They make brands, media and stores' },
  Founders: { word: 'FOUNDERS', hint: 'Their own bosses', line: 'They run their own company' },
  Public: { word: 'PUBLIC', hint: 'For the common good', line: 'They work for the public' },
  Manhattan: { word: 'MANHATTAN', hint: 'Island life', line: 'They all live in Manhattan' },
  Brooklyn: { word: 'BROOKLYN', hint: 'Over the bridge', line: 'They all live in Brooklyn' },
  Queens: { word: 'QUEENS', hint: 'Where the airports are', line: 'They all live in Queens' },
  'The Bronx': { word: 'BRONX', hint: 'Up north', line: 'They all live in the Bronx' },
  'New Jersey': { word: 'NEWJERSEY', hint: 'Across the Hudson', line: 'They all live in New Jersey' },
  Pennsylvania: { word: 'PENNSYLVANIA', hint: 'Down the turnpike', line: 'They all live in Pennsylvania' },
  Connecticut: { word: 'CONNECTICUT', hint: 'Up the coast', line: 'They all live in Connecticut' },
};
export const themeLine = (word: string) => Object.values(THEMES).find(t => t.word === word)?.line ?? '';

/**
 * A path through every square of a cols × rows board, each step to a side neighbour: rows snaked, then reshaped many times
 * by "backbite" moves (an end steps to a neighbour and the loop it makes is turned round), so every day's path differs.
 */
export function boardPath(cols: number, rows: number, rand: () => number): [number, number][] {
  let path: [number, number][] = [];
  for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) path.push([r, r % 2 ? cols - 1 - i : i]);
  const at = (r: number, c: number) => path.findIndex(([a, b]) => a === r && b === c);
  for (let n = 0; n < cols * rows * 12; n++) {
    if (rand() < 0.5) path.reverse();
    const [r, c] = path[path.length - 1];
    const next = ([[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]] as [number, number][]).filter(([a, b]) => a >= 0 && b >= 0 && a < rows && b < cols);
    const [nr, nc] = next[Math.floor(rand() * next.length)];
    const i = at(nr, nc);
    if (i === path.length - 2) continue;
    path = [...path.slice(0, i + 1), ...path.slice(i + 1).reverse()];
  }
  return path;
}

/** Names of one group whose letters, with the theme word, fill a board exactly: three to seven of them. */
function fill(names: Classmate[], theme: string, rand: () => number): { rows: number; picked: Classmate[] } | null {
  for (const rows of shuffled(ROWS, rand)) {
    const want = COLS * rows - theme.length;
    const pool = shuffled(names, rand), picked: Classmate[] = [];
    const go = (from: number, left: number): boolean => {
      if (left === 0) return picked.length >= 3;
      if (picked.length >= 7) return false;
      for (let i = from; i < pool.length; i++) {
        const w = pool[i].word;
        if (w.length > left || picked.some(p => p.word === w)) continue;
        picked.push(pool[i]);
        if (go(i + 1, left - w.length)) return true;
        picked.pop();
      }
      return false;
    };
    if (go(0, want)) return { rows, picked };
  }
  return null;
}

export function strandsOf(class_: Classmate[], seed: string): Strands | null {
  const rand = seeded(seed);
  const groups = new Map<Team | Area, Classmate[]>();
  for (const c of class_) for (const key of [c.team, c.area]) if (key) groups.set(key, [...(groups.get(key) ?? []), c]);
  for (const key of shuffled([...groups.keys()].filter(k => groups.get(k)!.length >= 3).sort(), rand)) {
    const theme = THEMES[key], made = fill(groups.get(key)!, theme.word, rand);
    if (!made) continue;
    const path = boardPath(COLS, made.rows, rand);
    const order = shuffled([{ word: theme.word, who: null as Classmate | null }, ...made.picked.map(c => ({ word: c.word, who: c as Classmate | null }))], rand);
    const letters = Array.from({ length: made.rows }, () => Array<string>(COLS).fill(''));
    let at = 0;
    const strands = order.map(({ word, who }) => {
      const cells = path.slice(at, at + word.length);
      at += word.length;
      cells.forEach(([r, c], i) => { letters[r][c] = word[i]; });
      return { word, cells, theme: !who, who: who && shown(who) };
    });
    return { cols: COLS, rows: made.rows, letters, hint: theme.hint, theme: theme.word, strands };
  }
  return null;
}

// ---- Fours: sixteen classmates, four groups of four by team or area. ----

export type Four = { key: Team | Area; label: string; people: (Shown & { word: string })[] };
const FOUR_LABEL: Record<Team | Area, string> = {
  Money: 'Work in finance', Health: 'Work in health', Builders: 'Build tech', Advisers: 'Consult or advise', Makers: 'Brands, media and stores',
  Founders: 'Run their own company', Public: 'Work for the public',
  Manhattan: 'Live in Manhattan', Brooklyn: 'Live in Brooklyn', Queens: 'Live in Queens', 'The Bronx': 'Live in the Bronx',
  'New Jersey': 'Live in New Jersey', Pennsylvania: 'Live in Pennsylvania', Connecticut: 'Live in Connecticut',
};

/** Four groups, each of four people who fit it and none of the other three: a team or an area of the day. */
export function foursOf(class_: Classmate[], seed: string): Four[] | null {
  const rand = seeded(seed);
  const keys = [...new Set(class_.flatMap(c => [c.team, c.area]).filter((k): k is Team | Area => !!k))].sort();
  const words = new Set<string>(), unique = class_.filter(c => !words.has(c.word) && words.add(c.word));
  for (let t = 0; t < 200; t++) {
    const four = shuffled(keys, rand).slice(0, 4);
    if (four.length < 4) return null;
    // Someone fits one group only: their team and area are not both among today's four.
    const groups = four.map(key => shuffled(unique.filter(c => (c.team === key || c.area === key) && four.filter(k => k === c.team || k === c.area).length === 1), rand).slice(0, 4));
    if (groups.every(g => g.length === 4)) return four.map((key, i) => ({ key, label: FOUR_LABEL[key], people: groups[i].map(c => ({ ...shown(c), word: c.word })) }));
  }
  return null;
}

// ---- Team guesser: five classmates, guess the team each is on. ----

export type TeamRound = { who: Shown; team: Team; options: Team[]; mates: Shown[] };
const ROUNDS = 5;

export function teamRoundsOf(class_: Classmate[], seed: string): TeamRound[] | null {
  const rand = seeded(seed);
  const placed = class_.filter(c => c.team), teams = TEAMS.filter(t => placed.some(c => c.team === t));
  if (teams.length < 4 || placed.length < ROUNDS) return null;
  return shuffled(placed, rand).slice(0, ROUNDS).map(c => {
    const team = c.team!;
    return {
      who: shown(c), team,
      options: shuffled([team, ...shuffled(teams.filter(t => t !== team), rand).slice(0, 3)], rand),
      mates: shuffled(placed.filter(m => m.team === team && m.id !== c.id), rand).slice(0, 4).map(shown),
    };
  });
}

// ---- The day's four, from one read of the class list. ----

export type WordGames = { bee: Bee | null; strands: Strands | null; fours: Four[] | null; team: TeamRound[] | null };
export function wordGamesOf(class_: Classmate[], seed: string): WordGames {
  return { bee: beeOf(class_, `${seed}:bee`), strands: strandsOf(class_, `${seed}:strands`), fours: foursOf(class_, `${seed}:fours`), team: teamRoundsOf(class_, `${seed}:team`) };
}
export async function dailyWordGames(q: Q, club: Club, day: string): Promise<WordGames> {
  return wordGamesOf(classmatesOf(await placedContacts(q, club)), `${club.loopId}:${day}`);
}
