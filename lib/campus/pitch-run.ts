import type { Db } from '../db';

/**
 * The live count for the pitch demo: one run, "6am run, Arts Quad", which the room tips by pressing I'm in at /run.
 * Five are already in before anyone in the room presses: the four faces the deck shows and Priya, the student in the
 * demo, who has just said "I'm in if 6 are". Every phone that presses adds one, with an animal face of its own. At
 * `need` it is on. The presenter resets it between rehearsals.
 */
export const PITCH_RUN = '6am';
/** Already in: the faces on the deck's Product slide, then Priya. */
export const SEEDED = ['01', '07', '12', '04', '31'];
/** Faces for the room's phones: any animal not already one of these. */
const FACES = Array.from({ length: 48 }, (_, i) => String(i + 1).padStart(2, '0')).filter(face => !SEEDED.includes(face));

export type PitchRun = { need: number; round: number; faces: string[]; count: number; on: boolean; mine: boolean };

/** The run before anyone in the room has pressed, and before its migration is run. */
export const unpressed = (): PitchRun => ({ need: 6, round: 0, faces: SEEDED, count: SEEDED.length, on: false, mine: false });

export async function readRun(db: Db, visitor: string | null): Promise<PitchRun> {
  const { rows: [run] } = await db.query<{ need: number; round: number }>('select need,round from pitch_run where id=$1', [PITCH_RUN]);
  if (!run) return unpressed();
  const { rows: taps } = await db.query<{ face: string; visitor: string }>('select face,visitor from pitch_run_tap where run_id=$1 and round=$2 order by at,visitor', [PITCH_RUN, run.round]);
  const faces = [...SEEDED, ...taps.map(tap => tap.face)];
  return { need: run.need, round: run.round, faces, count: faces.length, on: faces.length >= run.need, mine: !!visitor && taps.some(tap => tap.visitor === visitor) };
}

/** I'm in (or out again) from this phone. Pressing twice counts once. */
export async function tapRun(db: Db, visitor: string, inNow: boolean, pick = Math.random): Promise<PitchRun> {
  if (inNow) {
    const face = FACES[Math.floor(pick() * FACES.length) % FACES.length];
    await db.query(`insert into pitch_run_tap(run_id,round,visitor,face) select id,round,$2,$3 from pitch_run where id=$1 on conflict do nothing`, [PITCH_RUN, visitor, face]);
  } else {
    await db.query('delete from pitch_run_tap t using pitch_run r where r.id=$1 and t.run_id=r.id and t.round=r.round and t.visitor=$2', [PITCH_RUN, visitor]);
  }
  return readRun(db, visitor);
}

/** Starts the count over, with how many make it on: the five already in plus however many the room should add. */
export async function resetRun(db: Db, need: number): Promise<PitchRun> {
  const n = Math.min(200, Math.max(SEEDED.length + 1, Math.round(need) || 6));
  await db.query('update pitch_run set need=$2, round=round+1 where id=$1', [PITCH_RUN, n]);
  await db.query('delete from pitch_run_tap t using pitch_run r where r.id=$1 and t.run_id=r.id and t.round<r.round', [PITCH_RUN]);
  return readRun(db, null);
}
