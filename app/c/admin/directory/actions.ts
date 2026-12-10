'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { campusViewer, type CampusViewer } from '@/lib/campus/session';
import { createWorkspace } from '@/lib/emba/workspaces';
import { COHORTS, pasteLinkedins, setLinkedin, setNote, setPull, type Cohort } from '@/lib/people/contacts';
import { setTie } from '@/lib/people/ties';
import { allGroups, parseGroupKey, place, unplace } from '@/lib/people/roster';
import { deriveProfile, saveStated, type Stated } from '@/lib/people/group-profile';
import { checkIn, uncheck } from '@/lib/people/research';
import { DEALS } from '@/lib/deal/pledge';

// The admin's marks on the people graph (openspec people-graph). Each asks afresh whether the caller is the admin, then
// the page is drawn again where it stood. A refusal comes back as ?said= on the same page.

const text = (data: FormData, key: string) => String(data.get(key) ?? '').trim();
const id = (data: FormData, key: string) => { const value = text(data, key); return /^[0-9a-f-]{36}$/i.test(value) ? value : ''; };

async function mark(data: FormData, run: (viewer: CampusViewer) => Promise<void>): Promise<void> {
  const viewer = await campusViewer();
  if (!viewer?.admin) redirect('/');
  try { await run(viewer); } catch (error) {
    const back = text(data, 'back');
    const said = error instanceof Error ? error.message.slice(0, 200) : 'Not saved.';
    if (back.startsWith('/c/admin/directory')) redirect(`${back}${back.includes('?') ? '&' : '?'}said=${encodeURIComponent(said)}`);
    throw error;
  }
  revalidatePath('/c/admin/directory');
}

export async function setPullAction(data: FormData) { await mark(data, () => setPull(db(), id(data, 'contact'), Number(data.get('pull')))); }
export async function setNoteAction(data: FormData) { await mark(data, () => setNote(db(), id(data, 'contact'), String(data.get('note') ?? ''))); }
export async function setLinkedinAction(data: FormData) { await mark(data, () => setLinkedin(db(), id(data, 'contact'), text(data, 'linkedin'))); }

/** LinkedIn addresses pasted for many people at once. Lines it could not match come back to be fixed. */
export async function pasteLinkedinsAction(data: FormData) {
  let said = '';
  await mark(data, async () => {
    const cohort = text(data, 'cohort');
    if (!(cohort in COHORTS)) throw new Error('No such class.');
    const { set, left } = await pasteLinkedins(db(), cohort, String(data.get('pasted') ?? '').slice(0, 20000));
    said = `${set} LinkedIn ${set === 1 ? 'address' : 'addresses'} saved.${left.length ? ` Not matched (name or email, and the address, on one line): ${left.slice(0, 6).join(' / ')}${left.length > 6 ? ` and ${left.length - 6} more` : ''}` : ''}`;
  });
  const back = text(data, 'back');
  if (back.startsWith('/c/admin/directory')) redirect(`${back}${back.includes('?') ? '&' : '?'}said=${encodeURIComponent(said.slice(0, 600))}`);
}

export async function setTieAction(data: FormData) {
  const follows = text(data, 'follows');
  await mark(data, viewer => setTie(db(), id(data, 'contact'), id(data, 'other'), Number(data.get('strength')), follows === 'from' || follows === 'to' ? follows : 'both', viewer.personId));
}

export async function placeAction(data: FormData) {
  await mark(data, async viewer => {
    const group = parseGroupKey(text(data, 'group')), contactId = id(data, 'contact');
    if (!group || !contactId) throw new Error('Pick a group and a person.');
    await place(db(), { ...group, contactId, role: text(data, 'role') === 'lead' ? 'lead' : 'member', by: viewer.personId });
  });
}
export async function unplaceAction(data: FormData) {
  await mark(data, async () => {
    const group = parseGroupKey(text(data, 'group'));
    if (group) await unplace(db(), { ...group, contactId: id(data, 'contact') });
  });
}

const DOW = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
/** "Thu 19:00, Fri 6:30pm" → [{dow:4,start:'19:00'}, {dow:5,start:'18:30'}]. An unreadable entry is refused by name. */
function readWhen(typed: string): Stated['when'] {
  if (!typed) return undefined;
  return typed.split(',').map(part => part.trim()).filter(Boolean).map(part => {
    const match = part.toLowerCase().match(/^([a-z]{3})[a-z]*\s+(\d{1,2})(?::(\d\d))?\s*(am|pm)?$/);
    const dow = match ? DOW.indexOf(match[1]) : -1;
    if (!match || dow < 0) throw new Error(`Not saved: usual times ("${part}"). Write it like Thu 19:00.`);
    let hour = Number(match[2]) % (match[4] ? 12 : 24);
    if (match[4] === 'pm') hour += 12;
    return { dow, start: `${String(hour).padStart(2, '0')}:${match[3] ?? '00'}` };
  });
}
const whole = (typed: string) => typed === '' ? undefined : Number(typed);

export async function saveProfileAction(data: FormData) {
  await mark(data, async viewer => {
    const group = parseGroupKey(text(data, 'group'));
    if (!group) throw new Error('No such group.');
    const low = whole(text(data, 'low')), high = whole(text(data, 'high')), dollars = text(data, 'budget').replace(/^\$/, '');
    const stated: Record<string, unknown> = {
      job: text(data, 'job') || undefined,
      does: text(data, 'does') ? text(data, 'does').split(',').map(word => word.trim()).filter(Boolean) : undefined,
      cadence: text(data, 'cadence') || undefined,
      size: low !== undefined || high !== undefined ? { low: low ?? high, high: high ?? low } : undefined,
      when: readWhen(text(data, 'when')),
      budget_cents: dollars === '' ? undefined : Math.round(Number(dollars) * 100),
      decides: text(data, 'decides') || undefined,
      threshold: whole(text(data, 'threshold')),
    };
    for (const key of Object.keys(stated)) if (stated[key] === undefined) delete stated[key];
    await saveStated(db(), group.orgId, group.loopId, stated, viewer.personId);
  });
}

export async function deriveNowAction(data: FormData) {
  await mark(data, async () => {
    const group = parseGroupKey(text(data, 'group'));
    if (group) await deriveProfile(db(), group.orgId, group.loopId);
  });
}

/** Makes the class its own group (once) and places everyone in the cohort in it; pressed again, places anyone new. */
export async function classGroupAction(data: FormData) {
  await mark(data, async viewer => {
    const cohort = text(data, 'cohort');
    if (!(cohort in COHORTS)) throw new Error('No such class.');
    const handle = `@${cohort}/workspace`;
    let group = (await allGroups(db())).find(each => each.handle === handle);
    if (!group) {
      const made = await createWorkspace(db(), viewer.principal, { name: COHORTS[cohort as Cohort], description: '', namespace: cohort });
      group = { orgId: made.orgId, loopId: made.loopId, name: made.orgName, handle: made.handle, parentLoopId: null, depth: 0 };
    }
    await db().query(
      `insert into group_contact (org_id, loop_id, contact_id, placed_by) select $1, $2, id, $3 from contact where cohort = $4
       on conflict (org_id, loop_id, contact_id) do nothing`, [group.orgId, group.loopId, viewer.personId, cohort]);
  });
}

export async function checkInAction(data: FormData) {
  await mark(data, async viewer => {
    const slug = text(data, 'deal');
    if (!DEALS[slug]) throw new Error('No such deal.');
    if (text(data, 'undo')) await uncheck(db(), slug, text(data, 'email'));
    else await checkIn(db(), slug, text(data, 'email'), 'tap', viewer.personId);
  });
}

/** One drop in Who's close: the organizer's guess between two classmates, both ways. 3 is Close, 2 Hang out, 0 none. */
export async function closeToAction(contact: string, other: string, level: number): Promise<void> {
  const viewer = await campusViewer();
  if (!viewer?.admin) throw new Error('Only the admin can do this.');
  const uuid = /^[0-9a-f-]{36}$/i;
  if (!uuid.test(contact) || !uuid.test(other) || ![0, 2, 3].includes(level)) throw new Error('Not a pair.');
  await setTie(db(), contact, other, level, 'both', viewer.personId);
}
