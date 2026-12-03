// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { corrected, readByModel, readByRules, readingCounts, readIntentLine, type ModelCall } from '@/lib/campus/intent-reader';
import { findCampus } from '@/lib/campus/listings';
import { postIntent } from '@/lib/campus/intents';

// Spec: openspec/changes/conditional-intents/specs/intent-reading.
const TZ = 'America/New_York', NOW = new Date('2026-11-17T17:00:00Z'); // noon on Tuesday
const rules = (line: string) => readByRules(line, TZ, NOW);

describe('the rules', () => {
  it('read everything in a full line', () => {
    expect(rules('Run around the island before class, Thu 6am at Southpoint Park, if 5 come, under $20 @running')).toEqual({
      title: 'Run around the island before class', tags: ['running'], day: '2026-11-19', time: '06:00', place: 'Southpoint Park', costCents: null, minPeople: 5, maxCents: 2000,
    });
  });
  it('read cost in several wordings', () => {
    expect(rules('Pottery night $12').costCents).toBe(1200);
    expect(rules('Skating, costs $8 each').costCents).toBe(800);
    expect(rules('Picnic, free').costCents).toBe(0);
  });
  it('read the fewest people in several wordings', () => {
    expect(rules('Soccer if 6 people come').minPeople).toBe(6);
    expect(rules('Soccer with at least five').minPeople).toBe(5);
    expect(rules('Soccer, need 4 people').minPeople).toBe(4);
    expect(rules('Soccer 8+ people').minPeople).toBe(8);
    expect(rules('Soccer if 1 comes').minPeople).toBeNull();
  });
  it('read the most to pay in several wordings', () => {
    expect(rules('Dinner under $30').maxCents).toBe(3000);
    expect(rules('Dinner, max $15').maxCents).toBe(1500);
    expect(rules('Dinner up to $25.50').maxCents).toBe(2550);
    expect(rules('Dinner up to $25.50').costCents).toBeNull();
  });
  it('invent nothing that was not said', () => {
    expect(rules('learn to knit')).toEqual({ title: 'Learn to knit', tags: [], day: null, time: null, place: null, costCents: null, minPeople: null, maxCents: null });
    expect(rules('dinner at noon').place).toBeNull();
  });
  it('take a day said without a time', () => {
    expect(rules('Skating saturday')).toMatchObject({ day: '2026-11-21', time: null });
  });
});

describe('the model', () => {
  const answer = (json: object): ModelCall => async () => JSON.stringify(json);
  it('takes each field that passes its check, and the rules’ value for one that does not', async () => {
    const got = await readByModel('Run the island if five come, $0', TZ, NOW, [], answer({ title: 'Run the island', tags: [], day: null, time: null, place: null, costCents: 0, minPeople: 1, maxCents: null }));
    expect(got!.fields).toMatchObject({ title: 'Run the island', costCents: 0, minPeople: 5 });
    expect(got!.fellBack).toEqual(['minPeople']);
  });
  it('gives up when the call fails, answers nonsense, or is late', async () => {
    expect(await readByModel('x', TZ, NOW, [], async () => { throw new Error('down'); })).toBeNull();
    expect(await readByModel('x', TZ, NOW, [], async () => 'not json')).toBeNull();
    vi.useFakeTimers();
    const late = readByModel('x', TZ, NOW, [], () => new Promise(() => undefined));
    await vi.advanceTimersByTimeAsync(4100);
    expect(await late).toBeNull();
    vi.useRealTimers();
  });
});

describe('keeping readings', () => {
  let t: TestDb;
  beforeAll(async () => { t = await openTestDb(); });
  afterAll(async () => { await t?.close(); });
  beforeEach(async () => { await t.reset(); vi.unstubAllEnvs(); });

  it('sends the model only the line, the date and place names: no name, email or id', async () => {
    vi.stubEnv('INTENT_READER_MODEL', 'on');
    const me = await makePerson(t.db, 'Priya Patel');
    await t.db.query("update person set email='priya@cornell.edu' where id=$1", [me.id]).catch(() => undefined);
    const seen: string[] = [];
    const call: ModelCall = async ({ prompt, instructions }) => { seen.push(prompt, instructions); return '{}'; };
    const got = await readIntentLine(t.db, me.id, 'Run the island if 5 come', { tz: TZ, places: ['Southpoint Park'] }, NOW, call);
    expect(got.reader).toBe('model');
    for (const text of seen) { expect(text).not.toContain(me.id); expect(text).not.toMatch(/priya/i); }
    expect(seen[0]).toContain('Run the island if 5 come');
  });
  it('uses the rules alone while the switch is off', async () => {
    const me = await makePerson(t.db, 'Ana');
    let called = 0;
    const got = await readIntentLine(t.db, me.id, 'Run the island', { tz: TZ }, NOW, async () => { called++; return '{}'; });
    expect([got.reader, called]).toEqual(['rules', 0]);
  });
  it('counts readings, corrected ones and abandoned ones', async () => {
    const me = await makePerson(t.db, 'Ana'), campus = (await findCampus(t.db, 'cornell'))!;
    const kept = await readIntentLine(t.db, me.id, 'Run the island if 5 come', { tz: TZ }, NOW);
    const fixed = await readIntentLine(t.db, me.id, 'Swim if 3 come', { tz: TZ }, NOW);
    await readIntentLine(t.db, me.id, 'Never posted', { tz: TZ }, NOW);
    await postIntent(t.db, me.id, campus, { title: 'Run the island', reading: { id: kept.id, confirmed: kept.fields } }, NOW);
    await postIntent(t.db, me.id, campus, { title: 'Swim', reading: { id: fixed.id, confirmed: { ...fixed.fields, minPeople: 4 } } }, NOW);
    const counts = await readingCounts(t.db);
    const total = (key: 'readings' | 'corrected' | 'abandoned') => counts.reduce((sum, row) => sum + row[key], 0);
    expect([total('readings'), total('corrected'), total('abandoned')]).toEqual([3, 1, 1]);
    expect(corrected(kept.fields, kept.fields)).toBe(false);
  });
});
