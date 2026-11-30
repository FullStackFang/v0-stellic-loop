// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openTestDb, type TestDb } from '@/test/db';
import { readRun, resetRun, SEEDED, tapRun } from '@/lib/campus/pitch-run';

// The pitch demo's live count: five already in, the room's phones tip it to on.
const phone = (n: number) => String(n).padStart(32, '0');
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await resetRun(t.db, 7); });

describe('the pitch run', () => {
  it('starts with the five already in, not on', async () => {
    expect(await readRun(t.db, null)).toMatchObject({ need: 7, count: 5, on: false, mine: false, faces: SEEDED });
  });

  it('counts each phone once and is on at the number', async () => {
    await tapRun(t.db, phone(1), true);
    await tapRun(t.db, phone(1), true);
    expect(await readRun(t.db, phone(1))).toMatchObject({ count: 6, on: false, mine: true });
    expect((await readRun(t.db, phone(2))).mine).toBe(false);
    expect(await tapRun(t.db, phone(2), true)).toMatchObject({ count: 7, on: true });
  });

  it('gives a room phone a face that is not one already in', async () => {
    const run = await tapRun(t.db, phone(3), true, () => 0);
    expect(SEEDED).not.toContain(run.faces[SEEDED.length]);
  });

  it('lets a phone take its press back', async () => {
    await tapRun(t.db, phone(1), true);
    expect(await tapRun(t.db, phone(1), false)).toMatchObject({ count: 5, mine: false });
  });

  it('starts over on reset, with the new number, and never at or below the five already in', async () => {
    await tapRun(t.db, phone(1), true);
    const run = await resetRun(t.db, 12);
    expect(run).toMatchObject({ need: 12, count: 5, on: false });
    expect((await readRun(t.db, phone(1))).mine).toBe(false);
    expect((await resetRun(t.db, 2)).need).toBe(6);
  });
});
