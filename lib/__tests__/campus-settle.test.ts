// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { settle, short, type Person } from '@/lib/campus/settle';

// Spec: openspec/changes/conditional-intents/specs/conditional-intents, "Going only when the conditions hold"; design D2, D4.
const p = (id: string, minPeople = 2, maxCents: number | null = null): Person => ({ id, minPeople, maxCents });
const ids = (people: Person[]) => people.map(each => each.id).sort();

describe('settle', () => {
  it('five who each want five: nobody until the fifth, then all five', () => {
    const four = ['a', 'b', 'c', 'd'].map(id => p(id, 5));
    expect(settle(four, 0)).toEqual([]);
    expect(ids(settle([...four, p('e', 5)], 0))).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
  it('mixed numbers: 2, 2 and 5 makes the first two going and the third waiting', () => {
    expect(ids(settle([p('a', 2), p('b', 2), p('c', 5)], 0))).toEqual(['a', 'b']);
  });
  it('too dear: a person whose limit is under the cost is not going and does not count for anyone', () => {
    expect(ids(settle([p('a', 3), p('b', 3), p('c', 2, 2000)], 2500))).toEqual([]);
    expect(ids(settle([p('a', 2), p('b', 2), p('c', 2, 2000)], 2500))).toEqual(['a', 'b']);
    expect(ids(settle([p('a', 2), p('b', 2, 2500)], 2500))).toEqual(['a', 'b']);
  });
  it('one person is never going', () => {
    expect(settle([p('a', 2)], 0)).toEqual([]);
    expect(settle([], 0)).toEqual([]);
  });
  it('the open arm: everyone who can afford it is going, one person included', () => {
    expect(ids(settle([p('a', 5)], 0, 'open'))).toEqual(['a']);
    expect(ids(settle([p('a', 9), p('b', 2, 500)], 1000, 'open'))).toEqual(['a']);
  });
});

describe('short', () => {
  it('says how many more it takes at the person’s own terms', () => {
    const people = [p('a', 5), p('b', 2), p('c', 2)];
    expect(short(people[0], people, 0)).toBe(2);
    expect(short(people[1], people, 0)).toBe(0);
  });
  it('is null when the plan costs more than the person’s limit', () => {
    const people = [p('a', 2, 1000), p('b', 2)];
    expect(short(people[0], people, 2000)).toBeNull();
  });
  it('a lone person who says 2 needs one more', () => {
    expect(short(p('a'), [p('a')], 0)).toBe(1);
  });
  it('is 0 in the open arm for anyone who can afford it', () => {
    expect(short(p('a', 9), [p('a', 9)], 0, 'open')).toBe(0);
  });
});

// Every subset, so the rule's answer can be checked against all of them.
function* subsets<T>(all: T[]): Generator<T[]> {
  for (let mask = 0; mask < 1 << all.length; mask++) yield all.filter((_, i) => mask & (1 << i));
}
const valid = (set: Person[], cost: number) => set.length >= 2 && set.every(each => (each.maxCents === null || each.maxCents >= cost) && each.minPeople <= set.length);

describe('settle against every subset', () => {
  it('is valid, the largest, and holds every valid set', () => {
    let seed = 7;
    const rand = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    for (let round = 0; round < 400; round++) {
      const size = rand(9);
      const people = Array.from({ length: size }, (_, i) => p(`p${i}`, 2 + rand(7), rand(3) === 0 ? null : rand(4) * 500));
      const cost = rand(3) * 500;
      const got = settle(people, cost);
      const sets = [...subsets(people)].filter(set => valid(set, cost));
      const largest = Math.max(0, ...sets.map(set => set.length));
      if (got.length) expect(valid(got, cost)).toBe(true);
      expect(got.length).toBe(largest);
      for (const set of sets) for (const each of set) expect(got).toContain(each);
    }
  });
});
