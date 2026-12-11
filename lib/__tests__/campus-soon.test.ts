import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { addSoon, removeSoon, setSoon, soonList, toggleWant } from '@/lib/campus/soon';

// Coming soon (supabase/migrations/20261218100000_coming_soon.sql): one list, shown to people or kept to the admin.
let t: TestDb, ana: string, dev: string;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); await t.db.query('delete from soon_feature'); ana = (await makePerson(t.db, 'Ana')).id; dev = (await makePerson(t.db, 'Dev')).id; });

const admin = { personId: null, admin: true }, anyone = { personId: null, admin: false };
const idOf = async (name: string) => (await soonList(t.db, admin)).find(each => each.name === name)!.id;

describe('the Coming soon list', () => {
  it('keeps a new line to the admin until it is moved', async () => {
    await addSoon(t.db, true, { name: 'Split a bill', line: 'After dinner, in one tap.' });
    expect(await soonList(t.db, anyone)).toEqual([]);
    expect((await soonList(t.db, admin)).map(each => [each.name, each.state])).toEqual([['Split a bill', 'private']]);
    await setSoon(t.db, true, { id: await idOf('Split a bill'), state: 'soon' });
    expect((await soonList(t.db, anyone)).map(each => [each.name, each.line, each.state, each.wants])).toEqual([['Split a bill', 'After dinner, in one tap.', 'soon', 0]]);
  });

  it('counts who wants a feature, once each, and says which are the viewer\'s own', async () => {
    await addSoon(t.db, true, { name: 'Wants', line: '' }); const id = await idOf('Wants');
    await setSoon(t.db, true, { id, state: 'building' });
    expect(await toggleWant(t.db, ana, id)).toBe(true);
    expect(await toggleWant(t.db, dev, id)).toBe(true);
    expect((await soonList(t.db, { personId: ana, admin: false }))[0]).toMatchObject({ wants: 2, mine: true });
    expect(await toggleWant(t.db, ana, id)).toBe(false);
    expect((await soonList(t.db, { personId: ana, admin: false }))[0]).toMatchObject({ wants: 1, mine: false });
  });

  it('puts what is being built first, then what is next, then what shipped, the most wanted first', async () => {
    for (const [name, state] of [['Shipped one', 'shipped'], ['Next quiet', 'soon'], ['Next loud', 'soon'], ['Being built', 'building']] as const) { await addSoon(t.db, true, { name, line: '' }); await setSoon(t.db, true, { id: await idOf(name), state }); }
    await toggleWant(t.db, ana, await idOf('Next loud'));
    expect((await soonList(t.db, anyone)).map(each => each.name)).toEqual(['Being built', 'Next loud', 'Next quiet', 'Shipped one']);
  });

  it('refuses anyone but the admin, a second line of the same name, and wanting what is private or shipped', async () => {
    await expect(addSoon(t.db, false, { name: 'Sneaky', line: '' })).rejects.toThrow('Only the admin can do that.');
    await addSoon(t.db, true, { name: 'Real money', line: '' }); const id = await idOf('Real money');
    await expect(addSoon(t.db, true, { name: 'Real money', line: '' })).rejects.toThrow('That one is on the list already.');
    await expect(setSoon(t.db, false, { id, state: 'soon' })).rejects.toThrow('Only the admin can do that.');
    await expect(removeSoon(t.db, false, id)).rejects.toThrow('Only the admin can do that.');
    await expect(toggleWant(t.db, ana, id)).rejects.toThrow('That one is not on the list.');
    await setSoon(t.db, true, { id, state: 'shipped' });
    await expect(toggleWant(t.db, ana, id)).rejects.toThrow('That one is not on the list.');
  });

  it('removes a line with whoever wanted it', async () => {
    await addSoon(t.db, true, { name: 'Gone', line: '' }); const id = await idOf('Gone');
    await setSoon(t.db, true, { id, state: 'soon' }); await toggleWant(t.db, ana, id);
    await removeSoon(t.db, true, id);
    expect(await soonList(t.db, admin)).toEqual([]);
    expect((await t.db.query('select 1 from soon_want')).rows).toEqual([]);
  });
});
