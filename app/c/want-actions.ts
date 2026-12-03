'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { CampusError } from '@/lib/campus/errors';
import { gatewayReader } from '@/lib/campus/intent-reader-gateway';
import { readIntentLine, type Fields } from '@/lib/campus/intent-reader';
import { addPlan, answerAgain, answerPlan, cancelIntentPlan, closeIntentFor, joinIntent, leaveIntent, postIntent, setConditions, stayOnPlan, type Conditions } from '@/lib/campus/intents';
import { campusPlaces } from '@/lib/campus/places';
import { findCampus } from '@/lib/campus/listings';
import { campusViewer, mayUse, type CampusViewer } from '@/lib/campus/session';

// Every press on wants (openspec conditional-intents). Each asks afresh who is signed in, and acts only on the person's
// own campus (the admin on any). A signed-out caller gets `signIn`; the screen sends them to sign in and back.

export type WantResult = { ok: true; id?: string } | { ok: false; message: string; signIn?: boolean };
const OTHER_SCHOOL = "This is another school's list. Yours is under This week.";

async function act(run: (viewer: CampusViewer) => Promise<string | void>): Promise<WantResult> {
  const viewer = await campusViewer();
  if (!viewer) return { ok: false, signIn: true, message: 'Sign in to continue.' };
  try {
    const id = await run(viewer);
    revalidatePath('/c', 'layout'); revalidatePath('/o', 'layout');
    return id ? { ok: true, id } : { ok: true };
  } catch (error) {
    return { ok: false, message: error instanceof CampusError ? error.message : 'That did not go through. Try again.' };
  }
}
async function myCampus(viewer: CampusViewer, slug: string) {
  const campus = await findCampus(db(), String(slug));
  if (!campus || !mayUse(viewer, campus)) throw new CampusError(OTHER_SCHOOL);
  return campus;
}
const terms = (input: Conditions): Conditions => ({ minPeople: input?.minPeople == null ? null : Number(input.minPeople), maxCents: input?.maxCents == null ? null : Number(input.maxCents) });

/** What the panel shows while a person types: the line read into pills, and a close want. Read only on a pause or a press, never each key. */
export type WantRead = { ok: true; reading: string; fields: Fields; byModel: boolean; close: { id: string; title: string; tags: string[]; count: number } | null } | { ok: false; message: string; signIn?: boolean };
export async function readWantAction(slug: string, line: string): Promise<WantRead> {
  const viewer = await campusViewer();
  if (!viewer) return { ok: false, signIn: true, message: 'Sign in to continue.' };
  try {
    const campus = await myCampus(viewer, slug), text = String(line).slice(0, 400);
    if (!text.trim()) throw new CampusError('Say what you want to do.');
    const places = (await campusPlaces(db(), campus.id)).map(place => place.name);
    const read = await readIntentLine(db(), viewer.personId, text, { tz: campus.tz, places }, new Date(), gatewayReader);
    const close = await closeIntentFor(db(), campus.id, viewer.personId, text, read.fields.tags);
    return { ok: true, reading: read.id, fields: read.fields, byModel: read.reader === 'model', close: close && { id: close.id, title: close.title, tags: close.tags, count: close.count } };
  } catch (error) {
    return { ok: false, message: error instanceof CampusError ? error.message : 'That did not go through. Try again.' };
  }
}

/** Post: the fields as the person left them on the pills. A day and a time make its first plan; a place is needed for that. */
/** With `group`, the want is posted inside that group, seen only by its members (D11); postIntent checks the person is one. */
export async function postWantAction(slug: string, reading: string | null, fields: Fields, group: { orgId: string; loopId: string } | null = null): Promise<WantResult> {
  return act(async viewer => {
    const campus = await myCampus(viewer, slug), f = fields;
    const plan = f.day && f.time ? { starts: `${f.day}T${f.time}`, place: f.place, costCents: f.costCents } : null;
    if (plan && !f.place) throw new CampusError('Say where you meet, or take the day off to post the want alone.');
    const done = await postIntent(db(), viewer.personId, campus, { title: String(f.title ?? ''), tags: Array.isArray(f.tags) ? f.tags.map(String) : [], conditions: terms(f), via: 'typed', plan,
      group: group ? { orgId: String(group.orgId), loopId: String(group.loopId) } : null, reading: reading ? { id: String(reading), confirmed: f } : undefined });
    return done.id;
  });
}
export async function joinWantAction(intentId: string, conditions: Conditions = {}): Promise<WantResult> {
  return act(async viewer => { await joinIntent(db(), viewer.personId, String(intentId), terms(conditions)); });
}
export async function setTermsAction(intentId: string, conditions: Conditions): Promise<WantResult> {
  return act(async viewer => { await setConditions(db(), viewer.personId, String(intentId), terms(conditions)); });
}
export async function leaveWantAction(intentId: string): Promise<WantResult> {
  return act(async viewer => { await leaveIntent(db(), viewer.personId, String(intentId)); });
}
/** "+ Plan" on a want: a day and time ('YYYY-MM-DDTHH:mm'), a place and what it costs. */
export async function addWantPlanAction(intentId: string, plan: { starts: string; place: string; costCents: number | null }): Promise<WantResult> {
  return act(async viewer => (await addPlan(db(), viewer.personId, String(intentId), { starts: String(plan.starts), place: String(plan.place ?? ''), costCents: plan.costCents == null ? 0 : Number(plan.costCents) })).id);
}
export async function cancelWantPlanAction(planId: string): Promise<WantResult> {
  return act(async viewer => { await cancelIntentPlan(db(), { personId: viewer.personId, admin: viewer.admin }, String(planId)); });
}
/** "I can" or "Can't" on a plan. */
export async function answerPlanAction(planId: string, can: boolean): Promise<WantResult> {
  return act(async viewer => { await answerPlan(db(), viewer.personId, String(planId), can ? 'can' : 'cant'); });
}
/** "Stay" after fewer are going than the person said. */
export async function stayAction(planId: string): Promise<WantResult> {
  return act(async viewer => { await stayOnPlan(db(), viewer.personId, String(planId)); });
}
/** "I'm in again" or "Not this time" on a plan that happened. */
export async function againAction(planId: string, yes: boolean): Promise<WantResult> {
  return act(async viewer => (await answerAgain(db(), viewer.personId, String(planId), !!yes)) ?? undefined);
}
