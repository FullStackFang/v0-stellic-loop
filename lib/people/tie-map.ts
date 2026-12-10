import type { Q } from '@/lib/db';
import { animal, animalOf } from '@/lib/campus/animals';
import { DEALS } from '@/lib/deal/pledge';
import { callName, contacts } from './contacts';
import type { Tier } from './ties';

// The organizer's tie map (openspec people-graph, design D18): everyone in a class as an ink blot with their face, placed
// once on the server by who is tied to whom, so the page draws a still picture and nothing moves on its own. Admin only.

export type MapPerson = {
  id: string; name: string; first: string;
  /** The animal they have until they pick one: what the map draws. Their directory photo is shown only on the picked card. */
  face: string; photo: string | null;
  /** The organizer's "pulls people in" mark, 0 to 3. */
  pull: number;
  /** Indexes into `groups`, smallest group first. */
  groups: number[];
  /** Where they sit, and how big their blot is: bigger when more people would come for them. */
  x: number; y: number; r: number;
};
/** One direction of a tie, by index into `people`: level, what it rests on, the organizer's guess, events seen together. */
export type MapTie = { a: number; b: number; l: number; s: Tier; g: number | null; n: number | null };
/** A part of the class to look at alone: a group, or the people who said I'm in to a deal. */
export type MapSlice = { key: string; label: string; ids: number[] };
export type TieMap = { people: MapPerson[]; ties: MapTie[]; groups: string[]; slices: MapSlice[] };

export async function tieMap(q: Q, cohort: string): Promise<TieMap> {
  const everyone = await contacts(q, cohort);
  const at = new Map(everyone.map((person, i) => [person.id, i]));
  const [{ rows: links }, { rows: member }, { rows: pledged }] = await Promise.all([
    q.query<{ from_id: string; to_id: string; level: number; tier: Tier; guess: number | null; seen_n: number | null }>(
      `select v.from_id, v.to_id, v.level, v.tier, v.guess, v.seen_n from tie_level_v v
         join contact a on a.id = v.from_id join contact b on b.id = v.to_id
        where a.cohort = $1 and b.cohort = $1 and v.level >= 1`, [cohort]),
    q.query<{ contact_id: string; key: string; name: string }>(
      `with mine as (
         select gc.contact_id, gc.org_id, gc.loop_id from group_contact gc join contact c on c.id = gc.contact_id where c.cohort = $1
         union
         select c.id, r.org_id, r.loop_id from emba_role r join contact c on c.person_id = r.person_id
          where c.cohort = $1 and r.revoked_at is null and r.role <> 'follower')
       select m.contact_id, m.org_id || '/' || m.loop_id as key, coalesce(l.name, o.name) as name
         from mine m join emba_loop l on l.org_id = m.org_id and l.id = m.loop_id join emba_organization o on o.id = m.org_id`, [cohort]),
    q.query<{ slug: string; contact_id: string }>(
      `select distinct p.slug, c.id as contact_id from deal_pledge p join contact c on c.email = p.email where c.cohort = $1`, [cohort]),
  ]);

  const ties: MapTie[] = links.flatMap(row => {
    const a = at.get(row.from_id), b = at.get(row.to_id);
    return a === undefined || b === undefined ? [] : [{ a, b, l: row.level, s: row.tier, g: row.guess, n: row.seen_n }];
  });

  // Groups, biggest first. A group holding the whole class, or only one of it, says nothing about who sits near whom.
  const byGroup = new Map<string, { name: string; ids: number[] }>();
  for (const row of member) {
    const i = at.get(row.contact_id); if (i === undefined) continue;
    const group = byGroup.get(row.key) ?? { name: row.name, ids: [] };
    if (!group.ids.includes(i)) group.ids.push(i);
    byGroup.set(row.key, group);
  }
  const kept = [...byGroup.entries()].filter(([, group]) => group.ids.length >= 2 && group.ids.length < everyone.length).sort((x, y) => y[1].ids.length - x[1].ids.length);
  const groups = kept.map(([, group]) => group.name);
  const theirs: number[][] = everyone.map(() => []);
  kept.forEach(([, group], g) => { for (const i of group.ids) theirs[i].push(g); });
  for (const list of theirs) list.sort((x, y) => kept[x][1].ids.length - kept[y][1].ids.length);

  const in3 = everyone.map(() => 0);
  for (const tie of ties) if (tie.l === 3) in3[tie.b]++;
  const r = everyone.map((person, i) => 15 + 7 * Math.sqrt(in3[i]) + (person.pull === 3 ? 3 : 0));
  const { x, y } = placeMap(r, theirs.map(list => list[0] ?? -1), groups.length, ties);

  const people = everyone.map((person, i): MapPerson => {
    const name = callName(person);
    return {
      id: person.id, name, first: name.split(' ')[0],
      face: animal(animalOf(person.personId ?? person.id)), photo: person.photo ? `/c/admin/directory/photo/${person.id}` : null,
      pull: person.pull, groups: theirs[i], x: x[i], y: y[i], r: r[i],
    };
  });

  const deals = new Map<string, number[]>();
  for (const row of pledged) { const i = at.get(row.contact_id); if (i !== undefined && DEALS[row.slug]) deals.set(row.slug, [...deals.get(row.slug) ?? [], i]); }
  const slices: MapSlice[] = [
    ...kept.map(([key, group]) => ({ key: `g:${key}`, label: group.name, ids: group.ids })),
    ...[...deals].map(([slug, ids]) => ({ key: `d:${slug}`, label: DEALS[slug].title, ids })),
  ].filter(slice => slice.ids.length >= 2);
  return { people, ties, groups, slices };
}

/** Numbers from 0 to 1, the same run every time for the same start. */
function run(seed: number) {
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

/**
 * Where each blot sits: each group gathered round its own middle (the people in no group round one more), pulled
 * together by their ties and kept apart by their size, in a seeded number of steps and then left still. The same class
 * and ties always come out the same.
 */
export function placeMap(r: number[], home: number[], groupCount: number, ties: Pick<MapTie, 'a' | 'b' | 'l'>[]): { x: number[]; y: number[] } {
  const n = r.length, next = run(91 + n), X = new Float64Array(n), Y = new Float64Array(n);
  const club = home.map(g => g < 0 ? groupCount : g), sizes = Array.from({ length: groupCount + 1 }, () => 0);
  for (const g of club) sizes[g]++;
  // Bigger clusters nearer the middle, along a sunflower turn so none sit in a line.
  const order = sizes.map((size, g) => [size, g]).filter(([size]) => size).sort((p, q) => q[0] - p[0]).map(([, g]) => g);
  const centre: [number, number][] = sizes.map(() => [0, 0]); let acc = 0;
  order.forEach((g, at) => { acc += sizes[g] + 4; const turn = at * 2.39996 + .6, far = at === 0 ? 0 : Math.sqrt(acc) * 46; centre[g] = [Math.cos(turn) * far, Math.sin(turn) * far]; });
  const spread = () => (next() + next() + next() - 1.5) * 1.6;
  for (let i = 0; i < n; i++) { const s = Math.sqrt(sizes[club[i]]) * 26; X[i] = centre[club[i]][0] + spread() * s; Y[i] = centre[club[i]][1] + spread() * s; }
  const pairs = new Map<number, [number, number, number]>();
  for (const { a, b, l } of ties) { const k = Math.min(a, b) * n + Math.max(a, b), known = pairs.get(k); pairs.set(k, [Math.min(a, b), Math.max(a, b), Math.max(known?.[2] ?? 0, l)]); }
  const deg = new Uint16Array(n); for (const [a, b] of pairs.values()) { deg[a]++; deg[b]++; }
  const steps = n <= 60 ? 320 : n <= 400 ? 180 : 90, cell = 110;
  for (let step = 0; step < steps; step++) {
    const cool = 1 - step / steps, fx = new Float64Array(n), fy = new Float64Array(n), grid = new Map<number, number[]>();
    for (let i = 0; i < n; i++) { const k = Math.floor(X[i] / cell) * 65536 + Math.floor(Y[i] / cell); const c = grid.get(k); if (c) c.push(i); else grid.set(k, [i]); }
    for (let i = 0; i < n; i++) {
      const cx = Math.floor(X[i] / cell), cy = Math.floor(Y[i] / cell);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j of grid.get((cx + dx) * 65536 + cy + dy) ?? []) {
        if (j <= i) continue;
        let ex = X[j] - X[i], ey = Y[j] - Y[i]; const d = Math.hypot(ex, ey) || .1, min = (r[i] + r[j]) * 1.32 + 8;
        if (d >= cell) continue;
        let f = (cell - d) / cell * 1.4; if (d < min) f += (min - d) * .5;
        ex /= d; ey /= d; fx[i] -= ex * f; fy[i] -= ey * f; fx[j] += ex * f; fy[j] += ey * f;
      }
    }
    for (const [i, j, l] of pairs.values()) {
      const ex = X[j] - X[i], ey = Y[j] - Y[i], d = Math.hypot(ex, ey) || .1, rest = (r[i] + r[j]) * 1.4 + 34 - l * 6, f = (d - rest) * .012 * l / d;
      fx[i] += ex * f; fy[i] += ey * f; fx[j] -= ex * f; fy[j] -= ey * f;
    }
    for (let i = 0; i < n; i++) {
      const pull = deg[i] ? .03 : .05, [gx, gy] = centre[club[i]];
      fx[i] += (gx - X[i]) * pull - X[i] * .004; fy[i] += (gy - Y[i]) * pull - Y[i] * .004;
      const m = Math.hypot(fx[i], fy[i]), cap = 30 * cool + 2, s = (m > cap ? cap / m : 1) * (cool * .9 + .1);
      X[i] += fx[i] * s; Y[i] += fy[i] * s;
    }
  }
  const fix = (v: number) => Math.round(v * 10) / 10;
  return { x: [...X].map(fix), y: [...Y].map(fix) };
}
