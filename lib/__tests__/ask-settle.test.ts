// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { conditionTotals, conditionsSchema, settle, standing, type Yes } from '@/lib/asks/settle';

// Spec: openspec/changes/tool-members/specs/ask-conditions, "Counting drops and repeats" and "Organizers see totals only".
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const plainYes = (n: number): Yes => ({ person: id(n), conditions: null });
const atLeast = (n: number, least: number): Yes => ({ person: id(n), conditions: { min_people: least } });

describe('settle', () => {
  it('counts every plain yes', () => {
    const r = settle([plainYes(1), plainYes(2), plainYes(3)]);
    expect(r).toEqual({ counted: [id(1), id(2), id(3)], dropped: [], unresolved: [] });
  });

  it('a chain: 6 who each need 6, one leaves, the other 5 drop in turn', () => {
    const six = [1, 2, 3, 4, 5, 6].map(n => atLeast(n, 6));
    expect(settle(six).counted).toHaveLength(6);
    const r = settle(six.slice(1));
    expect(r.counted).toEqual([]);
    expect(r.dropped).toHaveLength(5);
  });

  it('one leaving drops two more: needs of 5, 4 and 4 over a floor of plain yeses', () => {
    // 2 plain, A needs 5, B needs 5 with A there, C needs 4. All five counted; when one plain yes leaves, A and B drop, then C has 2+1 and drops too.
    const yeses: Yes[] = [plainYes(1), plainYes(2), atLeast(3, 5), { person: id(4), conditions: { min_people: 5, with_person: id(3) } }, atLeast(5, 4)];
    expect(settle(yeses).counted).toHaveLength(5);
    const r = settle(yeses.slice(1));
    expect(r.counted).toEqual([id(2)]);
    expect(r.dropped).toEqual([id(3), id(4), id(5)]);
  });

  it('a named member must be counted too', () => {
    expect(settle([plainYes(1), { person: id(2), conditions: { with_person: id(1) } }]).counted).toEqual([id(1), id(2)]);
    expect(settle([{ person: id(2), conditions: { with_person: id(1) } }]).counted).toEqual([]);
    // Two who each need the other hold each other up.
    expect(settle([{ person: id(1), conditions: { with_person: id(2) } }, { person: id(2), conditions: { with_person: id(1) } }]).counted).toHaveLength(2);
  });

  it('checks cost and time when the ask has them, and flags them when it does not', () => {
    const cheap: Yes = { person: id(1), conditions: { max_cost: 20 } };
    expect(settle([cheap], { cost: 8 }).counted).toEqual([id(1)]);
    expect(settle([cheap], { cost: 25 }).counted).toEqual([]);
    expect(settle([cheap]).counted).toEqual([id(1)]);
    expect(settle([cheap]).unresolved).toEqual([id(1)]);
    const evening: Yes = { person: id(2), conditions: { window: { from: '2026-12-22T22:00:00Z', to: '2026-12-23T03:00:00Z' } } };
    expect(settle([evening], { startsAt: '2026-12-23T00:00:00Z' }).counted).toEqual([id(2)]);
    expect(settle([evening], { startsAt: '2026-12-23T15:00:00Z' }).counted).toEqual([]);
  });

  it('never solves most people, not with, or other: counted and flagged', () => {
    const r = settle([{ person: id(1), conditions: { max_people: 3 } }, { person: id(2), conditions: { not_with: id(1) } }, { person: id(3), conditions: { other: 'if it is not raining' } }, plainYes(4)]);
    expect(r.counted).toHaveLength(4);
    expect(r.unresolved).toEqual([id(1), id(2), id(3)]);
  });
});

describe('what people are told', () => {
  it('organizers get totals, never whose and never the words', () => {
    const yeses: Yes[] = [plainYes(1), atLeast(2, 8), atLeast(3, 8), atLeast(4, 8), atLeast(5, 5), { person: id(6), conditions: { with_person: id(1) } }, { person: id(7), conditions: { other: 'only if Sam brings snacks' } }];
    const lines = conditionTotals(yeses);
    expect(lines).toEqual(['3 people need at least 8', '1 person needs at least 5', '1 person needs a named member there', '1 condition needs you']);
    const all = lines.join(' ');
    expect(all).not.toContain('Sam');
    for (let n = 1; n <= 7; n++) expect(all).not.toContain(id(n));
  });

  it('each member who drops is told what they wait on', () => {
    const six = [2, 3, 4, 5, 6].map(n => atLeast(n, 6));
    const r = settle(six);
    expect(standing(id(2), six, r, () => '')).toEqual({ counted: false, line: 'Counted once 6 are in.' });
    const named: Yes[] = [{ person: id(1), conditions: { with_person: id(9) } }];
    expect(standing(id(1), named, settle(named), () => 'Maya')).toEqual({ counted: false, line: 'Counted once Maya is in.' });
    const many = [plainYes(1), plainYes(2), plainYes(3), plainYes(4), atLeast(5, 5)];
    expect(standing(id(5), many, settle(many), () => '').line).toBe('You\'re in. 5 are in, so your "at least 5" holds.');
  });
});

describe('conditionsSchema', () => {
  it('keeps the known kinds and drops the rest', () => {
    expect(conditionsSchema.parse({ min_people: 4, max_cost: 20, colour: 'red' })).toEqual({ min_people: 4, max_cost: 20 });
    expect(conditionsSchema.safeParse({ min_people: 1 }).success).toBe(false);
    expect(conditionsSchema.safeParse({ with_person: 'maya' }).success).toBe(false);
  });
});
