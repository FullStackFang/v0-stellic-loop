// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { openTestDb, type TestDb } from '@/test/db';
import { dealReady, placeOf, pledge, pledgeCount, schoolEmail } from '@/lib/deal/pledge';

let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.db.query('delete from deal_pledge'); });

it('takes a Cornell address, any case, and its subdomains; refuses others', () => {
  expect(schoolEmail('  Ab123@Cornell.EDU ')).toBe('ab123@cornell.edu');
  expect(schoolEmail('ab123@med.cornell.edu')).toBe('ab123@med.cornell.edu');
  expect(schoolEmail('ab123@gmail.com')).toBeNull();
  expect(schoolEmail('ab123@cornell.edu.evil.com')).toBeNull();
  expect(schoolEmail('ab123@notcornell.edu')).toBeNull();
  expect(schoolEmail('cornell.edu')).toBeNull();
  expect(schoolEmail('a b@cornell.edu')).toBeNull();
});

it('counts each email once and knows each place in line', async () => {
  expect(await dealReady(t.db)).toBe(true);
  expect(await pledge(t.db, 'granny-annies', 'a@cornell.edu')).toBe(1);
  expect(await pledge(t.db, 'granny-annies', 'b@cornell.edu')).toBe(2);
  expect(await pledge(t.db, 'granny-annies', 'a@cornell.edu')).toBe(2);
  expect(await pledge(t.db, 'other', 'a@cornell.edu')).toBe(1);
  expect(await pledgeCount(t.db, 'granny-annies')).toBe(2);
  expect(await placeOf(t.db, 'granny-annies', 'a@cornell.edu')).toBe(1);
  expect(await placeOf(t.db, 'granny-annies', 'b@cornell.edu')).toBe(2);
  expect(await placeOf(t.db, 'granny-annies', 'c@cornell.edu')).toBeNull();
});
