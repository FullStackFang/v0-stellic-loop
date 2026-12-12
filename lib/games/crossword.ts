import type { Q } from '@/lib/db';
import { animal, animalOf } from '@/lib/campus/animals';
import { callName, placedContacts, type Contact } from '@/lib/people/contacts';
import type { Club } from './store';

// The class crossword (public/demo/mockups-class-crossword.html): five or six classmates' first names cross each other,
// each clued by who they are on the class list (title, employer, where they are based). The same puzzle for the whole
// class on a day: the layout is drawn from a seed of the club and the day. A criss-cross, not a full grid, because a
// full grid needs filler words, and every answer here is a classmate.

/** One answer in the grid. `face` is the classmate's animal, shown once the name is filled in. */
export type XwEntry = { n: number; across: boolean; r: number; c: number; answer: string; clue: string; name: string; face: string };
export type Crossword = { rows: number; cols: number; entries: XwEntry[] };
/** A classmate who can be an answer. */
export type Candidate = { word: string; clue: string; name: string; face: string };
type Placed = { word: string; r: number; c: number; across: boolean };

/** The most names in one puzzle, the fewest, and the longest side of the grid (it has to fit a phone). */
const MOST = 6, FEWEST = 4, SIDE = 9;
const TRIES = 40;

/** A repeatable random number source from a string: the same club and day give the same puzzle. */
export function seeded(seed: string): () => number {
  let h = 2166136261;
  for (const ch of seed) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const bounds = (put: Placed[]) => {
  const ends = put.flatMap(p => [[p.r, p.c], p.across ? [p.r, p.c + p.word.length - 1] : [p.r + p.word.length - 1, p.c]]);
  const rs = ends.map(e => e[0]), cs = ends.map(e => e[1]);
  return { r0: Math.min(...rs), c0: Math.min(...cs), rows: Math.max(...rs) - Math.min(...rs) + 1, cols: Math.max(...cs) - Math.min(...cs) + 1 };
};

/**
 * Lays words out in the order given, each one crossing a word already down, where it crosses most and keeps the grid
 * smallest; a word that fits nowhere is left out. No two words touch except where they cross.
 */
export function layout(words: string[], most = MOST, side = SIDE): Placed[] {
  const cells = new Map<string, { ch: string; across: boolean; down: boolean }>();
  const put: Placed[] = [];
  const key = (r: number, c: number) => `${r},${c}`;
  const fits = (word: string, r: number, c: number, across: boolean): number => {
    const dr = across ? 0 : 1, dc = across ? 1 : 0;
    if (cells.has(key(r - dr, c - dc)) || cells.has(key(r + dr * word.length, c + dc * word.length))) return -1;
    let cross = 0;
    for (let i = 0; i < word.length; i++) {
      const rr = r + dr * i, cc = c + dc * i, here = cells.get(key(rr, cc));
      if (here) {
        if (here.ch !== word[i] || (across ? here.across : here.down)) return -1;
        cross++;
        continue;
      }
      if (cells.has(key(rr + dc, cc + dr)) || cells.has(key(rr - dc, cc - dr))) return -1;
    }
    return cross;
  };
  const place = (p: Placed) => {
    for (let i = 0; i < p.word.length; i++) {
      const k = p.across ? key(p.r, p.c + i) : key(p.r + i, p.c);
      const was = cells.get(k) ?? { ch: p.word[i], across: false, down: false };
      cells.set(k, { ...was, [p.across ? 'across' : 'down']: true });
    }
    put.push(p);
  };
  if (!words.length || words[0].length > side) return [];
  place({ word: words[0], r: 0, c: 0, across: true });
  for (const word of words.slice(1)) {
    if (put.length >= most) break;
    let best: (Placed & { score: number }) | null = null;
    for (const p of put) for (let i = 0; i < p.word.length; i++) for (let j = 0; j < word.length; j++) {
      if (p.word[i] !== word[j]) continue;
      const next: Placed = p.across ? { word, r: p.r - j, c: p.c + i, across: false } : { word, r: p.r + i, c: p.c - j, across: true };
      const cross = fits(word, next.r, next.c, next.across);
      if (cross < 1) continue;
      const { rows, cols } = bounds([...put, next]);
      if (rows > side || cols > side) continue;
      const score = cross * 100 - Math.max(rows, cols) * 3 - rows * cols / 10;
      if (!best || score > best.score) best = { ...next, score };
    }
    if (best) place({ word: best.word, r: best.r, c: best.c, across: best.across });
  }
  const { r0, c0 } = bounds(put);
  return put.map(p => ({ ...p, r: p.r - r0, c: p.c - c0 }));
}

/** The day's puzzle from the classmates who can be answers, or null when too few of them cross. */
export function crosswordOf(candidates: Candidate[], seed: string): Crossword | null {
  const rand = seeded(seed);
  let best: { put: Placed[]; area: number } | null = null;
  for (let t = 0; t < TRIES; t++) {
    const order = [...candidates];
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    // The first word anchors the grid: a middling one crosses best.
    const words = [...new Set(order.map(each => each.word))];
    const first = words.findIndex(word => word.length >= 5 && word.length <= 7);
    if (first > 0) words.unshift(...words.splice(first, 1));
    const put = layout(words);
    const { rows, cols } = put.length ? bounds(put) : { rows: 0, cols: 0 };
    if (!best || put.length > best.put.length || (put.length === best.put.length && rows * cols < best.area)) best = { put, area: rows * cols };
    if (best.put.length >= MOST && best.area <= 49) break;
  }
  if (!best || best.put.length < FEWEST) return null;
  const { rows, cols } = bounds(best.put);
  // Numbered in reading order, as crosswords are; a square that starts two words has one number.
  const starts = [...new Set(best.put.map(p => p.r * 100 + p.c))].sort((a, b) => a - b);
  const entries = best.put.map(p => {
    const who = candidates.find(each => each.word === p.word)!;
    return { n: starts.indexOf(p.r * 100 + p.c) + 1, across: p.across, r: p.r, c: p.c, answer: p.word, clue: who.clue, name: who.name, face: who.face };
  }).sort((a, b) => Number(b.across) - Number(a.across) || a.n - b.n);
  return { rows, cols, entries };
}

/** A first name as a crossword answer: letters only, accents dropped, three to eight of them. Null for anything else. */
export function answerOf(first: string): string | null {
  const plain = first.normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (!/^[A-Za-z][A-Za-z'’-]*$/.test(plain)) return null;
  const word = plain.replace(/['’-]/g, '').toUpperCase();
  return word.length >= 3 && word.length <= SIDE - 1 ? word : null;
}

/** Who a classmate is, from the class list: "VP, Strategy at Pfizer · based in Hoboken". Null when the list says nothing. */
export function clueOf(contact: Pick<Contact, 'title' | 'employer' | 'location'>): string | null {
  const title = contact.title?.trim(), employer = contact.employer?.trim(), place = contact.location?.trim();
  const role = title && employer ? (title.toLowerCase().includes(employer.toLowerCase()) ? title : `${title} at ${employer}`) : title || employer;
  const parts = [role, place && `based in ${place}`].filter(Boolean) as string[];
  if (!parts.length) return null;
  const clue = parts.join(' · ');
  return clue[0].toUpperCase() + clue.slice(1);
}

/** The classmates on the class list who can be answers: a usable first name and something to clue them by. */
export function candidatesOf(contacts: Contact[]): Candidate[] {
  return contacts.flatMap(contact => {
    const name = callName(contact), first = name.split(' ')[0];
    const word = answerOf(first), clue = clueOf(contact);
    // A clue that gives the name away ("Founder at Tamir Labs") is no clue.
    if (!word || !clue || clue.toUpperCase().includes(word)) return [];
    return [{ word, clue, name: first, face: animal(animalOf(contact.personId ?? contact.id)) }];
  });
}

/** The club's puzzle for a day on its clock. */
export async function dailyCrossword(q: Q, club: Club, day: string): Promise<Crossword | null> {
  return crosswordOf(candidatesOf(await placedContacts(q, club)), `${club.loopId}:${day}`);
}
