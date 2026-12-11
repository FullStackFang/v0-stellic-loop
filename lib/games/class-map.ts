import type { Q } from '@/lib/db';
import { animal, animalOf } from '@/lib/campus/animals';
import { callName } from '@/lib/people/contacts';
import { mapFilled } from './today';
import type { Club } from './store';

// The class map (openspec club-games-nyt D10), as approved in public/demo/mockups-class-map-mixed.html?look=wash: each
// crowd a watercolour pool grown out from the viewer, neighbouring crowds that share ties bleeding into each other, and
// the viewer's own ties in red. The layout runs here, seeded by the club and the day, so it is the same all day and says
// nothing about which dot is whom. What leaves the server: positions and crowds, how many ties run between neighbouring
// crowds (two or more only, never which two people), and only the viewer's own said ties, each with that classmate's
// animal face, first name, what the viewer said and their crowd. No id, name or tie of any other dot.

/** A dot: where it sits, how big, and its crowd (-1 is the viewer). */
export type Dot = { x: number; y: number; r: number; c: number };
/** A crowd's tag: its group's name, or null for "Everyone else" (no tag), and where the tag sits. */
export type Crowd = { name: string | null; lx: number; ly: number };
/** A bleed between two neighbouring crowds, drawn between their two nearest dots, as wide as how many ties it carries. */
export type Bridge = { a: number; b: number; n: number };
/** One of the viewer's said ties: which dot, the face and name shown on it, what they said (3 Close, 2 Hang out). */
export type Tie = { dot: number; face: string; name: string; level: 2 | 3; crowd: string | null };
export type ClassMap = { dots: Dot[]; crowds: Crowd[]; bridges: Bridge[]; you: { dot: number; face: string } | null; ties: Tie[]; map: number };

/** A crowd needs four placed people to carry its name; smaller groups join Everyone else. */
export const CROWD_FLOOR = 4;
/** Everyone else is cut into bunches about this big, so it spreads round the map like the named crowds. */
const BUNCH = 14;
/** A bridge needs this many ties across, so one person's tie is never drawn on its own. */
const BRIDGE_FLOOR = 2;
const GOLD = 2.39996, SPACE = 12.5;

const hash = (text: string) => [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
function run(seed: number) {
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const shuffle = <T,>(xs: T[], rnd: () => number) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const round = (n: number) => Math.round(n * 10) / 10;

export type LayoutInput = {
  /** Every placed contact's id. */
  people: string[];
  /** Inner groups by name with their placed contacts, any order. */
  groups: { name: string; ids: string[] }[];
  /** Pairs who know each other (level 2 or more, either way). */
  knows: [string, string][];
  /** The viewer's contact, drawn in the middle, and whom they said they know. */
  viewer: string | null; said: string[];
  /** The club and the day: the same seed draws the same map. */
  seed: string;
};

/**
 * Lays the class out. Pure, for tests. Crowds sit on a spiral round the viewer: the ones holding the viewer's ties first,
 * so those ties sit close in; each crowd grows outward from its seed, the viewer's ties placed first at its near edge.
 * Then the ties between neighbouring crowds are counted into bridges. Returns the dots with their contact ids beside them
 * (kept on the server), the crowds and the bridges.
 */
export function layout(input: LayoutInput): { dots: (Dot & { id: string })[]; crowds: Crowd[]; bridges: Bridge[] } {
  const rnd = run(hash(input.seed));
  const ids = new Set(input.people), others = input.people.filter(id => id !== input.viewer), said = new Set(input.said);
  // Each person in the biggest group they are in; groups under the floor go to Everyone else, cut into bunches.
  const sized = input.groups.map(g => ({ name: g.name, ids: g.ids.filter(id => ids.has(id) && id !== input.viewer) }))
    .filter(g => g.ids.length >= CROWD_FLOOR).sort((a, b) => b.ids.length - a.ids.length || a.name.localeCompare(b.name));
  const home = new Map<string, number>();
  sized.forEach((g, i) => g.ids.forEach(id => { if (!home.has(id)) home.set(id, i); }));
  const crowds: { name: string | null; ids: string[] }[] = sized.map((g, i) => ({ name: g.name, ids: g.ids.filter(id => home.get(id) === i) })).filter(g => g.ids.length > 0);
  const rest = shuffle(others.filter(id => !home.has(id)), rnd), bunches = Math.max(1, Math.round(rest.length / BUNCH));
  for (let b = 0; b < bunches && rest.length; b++) crowds.push({ name: null, ids: rest.filter((_, i) => i % bunches === b) });
  // Ties between crowds, counted per pair.
  const crowdOf = new Map<string, number>(); crowds.forEach((c, ci) => c.ids.forEach(id => crowdOf.set(id, ci)));
  const between = new Map<string, number>(), pair = (a: number, b: number) => a < b ? `${a}:${b}` : `${b}:${a}`;
  for (const [x, y] of input.knows) {
    const a = crowdOf.get(x), b = crowdOf.get(y);
    if (a !== undefined && b !== undefined && a !== b) between.set(pair(a, b), (between.get(pair(a, b)) ?? 0) + 1);
  }
  const shared = (a: number, b: number) => between.get(pair(a, b)) ?? 0;
  // The order they are set down: the viewer's ties' crowds first, nearest; then whichever shares most with those already
  // down, so crowds that share ties land side by side; then by size.
  const mine = (ci: number) => crowds[ci].ids.filter(id => said.has(id)).length;
  const order: number[] = [], left = new Set(crowds.map((_, i) => i));
  while (left.size) {
    const pick = [...left].sort((a, b) => mine(b) - mine(a) || order.reduce((s, o) => s + shared(o, b), 0) - order.reduce((s, o) => s + shared(o, a), 0) || crowds[b].ids.length - crowds[a].ids.length || a - b)[0];
    order.push(pick); left.delete(pick);
  }

  const dots: (Dot & { id: string })[] = [], grid = new Map<string, Dot[]>();
  const cell = (x: number, y: number) => `${Math.floor(x / SPACE)},${Math.floor(y / SPACE)}`;
  const crowded = (x: number, y: number) => {
    const cx = Math.floor(x / SPACE), cy = Math.floor(y / SPACE);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const d of grid.get(`${cx + i},${cy + j}`) ?? []) if (Math.hypot(d.x - x, d.y - y) < SPACE) return true;
    return false;
  };
  const put = (dot: Dot & { id: string }) => { dots.push(dot); const k = cell(dot.x, dot.y); grid.set(k, [...grid.get(k) ?? [], dot]); return dot; };
  if (input.viewer && ids.has(input.viewer)) put({ id: input.viewer, x: 0, y: 0, r: 12, c: -1 });
  const turn = rnd() * Math.PI * 2, angle = new Map<number, number>();
  let area = 0;
  order.forEach((ci, j) => {
    const crowd = crowds[ci], d = 118 + 17 * Math.sqrt(area);
    area += crowd.ids.length * 1.25;
    // Beside the crowd already down that it shares most ties with; else on the spiral.
    const partner = order.slice(0, j).filter(o => shared(o, ci) >= BRIDGE_FLOOR).sort((x, y) => shared(ci, y) - shared(ci, x))[0];
    const a = partner === undefined ? turn + j * GOLD
      : angle.get(partner)! + (rnd() < .5 ? -1 : 1) * (Math.sqrt(crowds[partner].ids.length) + Math.sqrt(crowd.ids.length)) * 10 / d;
    angle.set(ci, a);
    const queue = [...crowd.ids.filter(id => said.has(id)), ...shuffle(crowd.ids.filter(id => !said.has(id)), rnd)];
    const own: Dot[] = [];
    for (const id of queue) {
      let spot: { x: number; y: number } | null = null;
      if (!own.length) {
        // The seed: on the spiral, nudged off anyone already there.
        let x = Math.cos(a) * d, y = Math.sin(a) * d;
        for (let k = 0; k < 80 && crowded(x, y); k++) { x += (rnd() - .5) * 30; y += (rnd() - .5) * 30; }
        spot = { x, y };
      }
      for (let k = 0; k < 400 && !spot; k++) {
        const p = own[Math.floor(rnd() * own.length)], dir = a + (rnd() - .5) * 2.8, step = (13 + rnd() * 7) * (1 + k / 200);
        const x = p.x + Math.cos(dir) * step, y = p.y + Math.sin(dir) * step;
        if (!crowded(x, y) && Math.hypot(x, y) >= 92) spot = { x, y };
      }
      for (let k = 0; !spot; k++) { const dir = rnd() * Math.PI * 2, far = d + 40 + k * 3, x = Math.cos(dir) * far, y = Math.sin(dir) * far; if (!crowded(x, y)) spot = { x, y }; }
      own.push(put({ id, x: round(spot.x), y: round(spot.y), r: said.has(id) ? 5 : round(2.6 + rnd() * 1.1), c: ci }));
    }
  });

  // A pair of crowds sharing enough ties, whose nearest dots are close, bleeds between those two dots.
  const index = new Map(dots.map((dot, i) => [dot, i])), bridges: Bridge[] = [];
  for (const [key, n] of [...between].sort(([a], [b]) => a.localeCompare(b))) {
    if (n < BRIDGE_FLOOR) continue;
    const [ca, cb] = key.split(':').map(Number), A = dots.filter(dot => dot.c === ca), B = dots.filter(dot => dot.c === cb);
    let best: [Dot, Dot, number] | null = null;
    for (const p of A) for (const q of B) { const e = Math.hypot(p.x - q.x, p.y - q.y); if (!best || e < best[2]) best = [p, q, e]; }
    if (best && best[2] < 110) bridges.push({ a: index.get(best[0] as Dot & { id: string })!, b: index.get(best[1] as Dot & { id: string })!, n });
  }
  return {
    dots, bridges,
    crowds: crowds.map((crowd, ci) => {
      const own = dots.filter(dot => dot.c === ci);
      return { name: crowd.name, lx: Math.round(own.reduce((s, dot) => s + dot.x, 0) / own.length), ly: Math.round(Math.min(...own.map(dot => dot.y)) - 16) };
    }),
  };
}

/** The class map for one member of a club on one day. `viewer` is their own contact placed in the club, or null. */
export async function classMap(q: Q, club: Club, viewer: string | null, day: string): Promise<ClassMap> {
  const [{ rows: people }, { rows: groups }, { rows: knows }, { rows: said }] = await Promise.all([
    q.query<{ id: string; personId: string | null; name: string | null; preferred: string | null; email: string }>(
      `select c.id, c.person_id as "personId", c.name, c.preferred, c.email from contact c
         join group_contact gc on gc.contact_id = c.id and gc.org_id = $1 and gc.loop_id = $2 order by c.id`, [club.orgId, club.loopId]),
    q.query<{ name: string; ids: string[] }>(
      `select coalesce(l.name, o.name) as name, array_agg(gc.contact_id::text order by gc.contact_id) as ids
         from group_contact gc join emba_loop l on l.org_id = gc.org_id and l.id = gc.loop_id join emba_organization o on o.id = gc.org_id
        where gc.org_id = $1 and gc.loop_id <> $2
          and gc.contact_id in (select contact_id from group_contact where org_id = $1 and loop_id = $2)
        group by gc.org_id, gc.loop_id, l.name, o.name`, [club.orgId, club.loopId]),
    q.query<{ a: string; b: string }>(
      `select t.from_id as a, t.to_id as b from tie_level_v t
         join group_contact ga on ga.contact_id = t.from_id and ga.org_id = $1 and ga.loop_id = $2
         join group_contact gb on gb.contact_id = t.to_id and gb.org_id = $1 and gb.loop_id = $2
        where t.level >= 2`, [club.orgId, club.loopId]),
    viewer
      ? q.query<{ id: string; level: number }>(
        `select m.to_id as id, m.level from contact_tie_mark m join group_contact gc on gc.contact_id = m.to_id and gc.org_id = $2 and gc.loop_id = $3
          where m.source = 'member' and m.from_id = $1 and m.level >= 2 order by m.to_id`, [viewer, club.orgId, club.loopId])
      : Promise.resolve({ rows: [] as { id: string; level: number }[] }),
  ]);
  const placed = viewer && people.some(p => p.id === viewer) ? viewer : null;
  const { dots, crowds, bridges } = layout({
    people: people.map(p => p.id), groups, knows: knows.map(row => [row.a, row.b] as [string, string]),
    viewer: placed, said: said.map(row => row.id), seed: `${club.loopId}:${day}`,
  });
  const index = new Map(dots.map((d, i) => [d.id, i])), byId = new Map(people.map(p => [p.id, p]));
  const faceOf = (id: string) => { const p = byId.get(id)!; return animal(animalOf(p.personId ?? p.id)); };
  return {
    dots: dots.map(({ x, y, r, c }) => ({ x, y, r, c })),
    crowds, bridges,
    you: placed ? { dot: index.get(placed)!, face: faceOf(placed) } : null,
    ties: said.filter(row => index.has(row.id)).map(row => {
      const p = byId.get(row.id)!, dot = index.get(row.id)!;
      return { dot, face: faceOf(row.id), name: callName(p).split(' ')[0], level: row.level >= 3 ? 3 : 2, crowd: crowds[dots[dot].c]?.name ?? null };
    }),
    map: await mapFilled(q, club, placed),
  };
}
