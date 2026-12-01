// @vitest-environment node
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate } from '@/lib/emba/access';
import { startGroup } from '@/lib/emba/group-start';
import type { HomeNumbers, Need, Want } from '@/lib/home/home';
import { askPro, cleanNote, NOTE_MODEL, noteInput, proFor, weekOf, writeWeekNote, type NoteWriter } from '@/lib/home/pro';

// Spec: openspec/changes/organizer-home/specs/organizer-home, "The week's note" and "Organizer Pro is shown to all and asked for".
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); }); afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); });
afterEach(() => { vi.unstubAllEnvs(); });

async function person(email: string, name: string) {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2099-01-01'), verifiedEmail: email })))!;
}
async function crew() {
  const maya = await person('maya@example.test', 'Maya Lead'), dev = await person('dev@example.test', 'Dev Shah');
  const { group } = await startGroup(t.db, maya, { name: '6am Crew', slug: 'sixam', parent: null, links: [], people: [], note: '', files: [] });
  const scope = { orgId: group.orgId, loopId: group.loopId };
  await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2)', [scope.orgId, dev.personId]);
  await t.db.query("insert into emba_role(org_id,loop_id,person_id,role) values($1,$2,$3,'member')", [scope.orgId, scope.loopId, dev.personId]);
  return { maya, dev, scope };
}
const numbers: HomeNumbers = { next: { title: 'Tuesday run', going: 3, day: 'Thursday', time: '6:00 AM' }, members: { count: 12, joined: 2 }, dues: { round: 'Spring 2027', total: '$90', paid: 9, of: 12 }, weeks: { running: 3, lastWeek: 5, cameBack: 4 } };
const needs: Need[] = [{ kind: 'confirm', count: 1, personId: '11111111-1111-4111-8111-111111111111', name: 'Noor Ali', amount: '$10' }, { kind: 'remind', count: 2, askedDaysAgo: null }];
const wants: Want[] = [{ title: 'A Sunday long run', count: 3 }];
const FACTS = { numbers, needs, wants };
const MONDAY = new Date('2026-12-07T15:00:00Z');
const pro = (scope: { orgId: string; loopId: string }) => t.db.query('insert into group_pro(org_id,loop_id) values($1,$2)', [scope.orgId, scope.loopId]);
function writer(answer = 'Three are going on Thursday and the group has met three weeks in a row. Two have not paid dues. Three want a Sunday long run: plan it next.') {
  const asked: Parameters<NoteWriter>[0][] = [];
  return { asked, write: (async input => { asked.push(input); return answer; }) as NoteWriter };
}

it('a week starts on Monday', () => {
  expect(weekOf(new Date('2026-12-07T00:00:00Z'))).toBe('2026-12-07');
  expect(weekOf(new Date('2026-12-13T23:59:00Z'))).toBe('2026-12-07');
  expect(weekOf(new Date('2026-12-14T00:00:00Z'))).toBe('2026-12-14');
});

it('gives the model the numbers and wants, and no member\'s name or id', () => {
  const sent = noteInput(FACTS);
  expect(sent).toContain('"going":3'); expect(sent).toContain('A Sunday long run'); expect(sent).toContain('"kind":"confirm","count":1,"amount":"$10"');
  expect(sent).not.toContain('Noor'); expect(sent).not.toContain('11111111'); expect(sent).not.toContain('personId'); expect(sent).not.toContain('@');
});

it('keeps a note of a few plain sentences, and nothing else', () => {
  expect(cleanNote('  Three are going.\nPlan a long run. ')).toBe('Three are going. Plan a long run.');
  expect(cleanNote('')).toBeNull();
  expect(cleanNote('One. Two. Three. Four. Five. Six.')).toBeNull();
  expect(cleanNote('x'.repeat(601))).toBeNull();
});

it('Get Pro puts an owner or organizer on the list, once, and takes nothing', async () => {
  const f = await crew();
  expect(await proFor(t.db, f.maya, f.scope)).toEqual({ pro: false, asked: false, note: null });
  await askPro(t.db, f.maya, f.scope); await askPro(t.db, f.maya, f.scope);
  expect(await proFor(t.db, f.maya, f.scope)).toEqual({ pro: false, asked: true, note: null });
  expect((await t.db.query('select 1 from group_pro_ask')).rows.length).toBe(1);
  await expect(askPro(t.db, f.dev, f.scope)).rejects.toThrow('Only an owner or organizer');
  expect(await proFor(t.db, f.dev, f.scope)).toBeNull();
});

it('never reaches the model while the switch is off, or for a group that is not on Pro', async () => {
  const f = await crew(), w = writer();
  await pro(f.scope);
  expect(await writeWeekNote(t.db, f.maya, f.scope, FACTS, w.write, MONDAY)).toBe(false);
  vi.stubEnv('LOOP_HOME_NOTE_MODEL', 'on');
  await t.db.query('delete from group_pro');
  expect(await writeWeekNote(t.db, f.maya, f.scope, FACTS, w.write, MONDAY)).toBe(false);
  await pro(f.scope);
  expect(await writeWeekNote(t.db, f.dev, f.scope, FACTS, w.write, MONDAY)).toBe(false);
  expect(w.asked).toEqual([]);
});

it('writes one note a week for a Pro group, from the numbers alone', async () => {
  vi.stubEnv('LOOP_HOME_NOTE_MODEL', 'on');
  const f = await crew(), w = writer();
  await pro(f.scope);
  expect(await writeWeekNote(t.db, f.maya, f.scope, FACTS, w.write, MONDAY)).toBe(true);
  expect(w.asked).toHaveLength(1);
  expect(w.asked[0].model).toBe(NOTE_MODEL);
  expect(w.asked[0].prompt).toBe(noteInput(FACTS));
  expect(w.asked[0].instructions).toContain('Name no person.');
  expect((await proFor(t.db, f.maya, f.scope, MONDAY))!.note).toMatch(/^Three are going on Thursday/);
  // Opened again the same week: the model is not asked again.
  expect(await writeWeekNote(t.db, f.maya, f.scope, FACTS, w.write, new Date('2026-12-10T09:00:00Z'))).toBe(false);
  expect(w.asked).toHaveLength(1);
  // Next week has no note until one is written.
  expect((await proFor(t.db, f.maya, f.scope, new Date('2026-12-14T09:00:00Z')))!.note).toBeNull();
});

it('keeps nothing when the model fails or says too much, so the rule-written note stands', async () => {
  vi.stubEnv('LOOP_HOME_NOTE_MODEL', 'on');
  const f = await crew();
  await pro(f.scope);
  expect(await writeWeekNote(t.db, f.maya, f.scope, FACTS, writer('x'.repeat(900)).write, MONDAY)).toBe(false);
  await expect(writeWeekNote(t.db, f.maya, f.scope, FACTS, async () => { throw new Error('down'); }, MONDAY)).rejects.toThrow('down');
  expect((await proFor(t.db, f.maya, f.scope, MONDAY))!.note).toBeNull();
});

it('before its migration there is no Pro to show', async () => {
  const f = await crew();
  await t.db.query('alter table group_pro rename to group_pro_away');
  try {
    expect(await proFor(t.db, f.maya, f.scope)).toBeNull();
    await expect(askPro(t.db, f.maya, f.scope)).rejects.toThrow('Pro is not open yet.');
  } finally { await t.db.query('alter table group_pro_away rename to group_pro'); }
});
