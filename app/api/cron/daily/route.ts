import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { isIdled } from "@/lib/quorum";
import { allBoards } from "@/lib/load";
import type { Proposal } from "@/lib/types";
import { rereadLinkedEvents } from "@/lib/emba/team-event-links";
import { rebuildTies } from "@/lib/campus/agent";
import { suggestGroups } from "@/lib/campus/suggest-groups";
import { deriveAll } from "@/lib/people/group-profile";
import { report } from '@/lib/errors/logged';
import { purgeConditionWords, purgeDueDeletions } from '@/lib/emba/privacy';

// The re-read of linked events fetches one page per event.
export const maxDuration = 300;

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/**
 * Writes `proposal_idled` once for every open proposal past its idle day.
 * Idling itself is computed at read time; this only stamps when. Never sends anything.
 */
export async function GET(req: Request) {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });
  const q = db();
  const boards = await allBoards(q);
  let idled = 0;
  for (const board of boards) {
    const { rows } = await q.query<Proposal>("select * from proposal where board_id = $1 and status = 'open'", [board.id]);
    for (const p of rows.filter((p) => isIdled(p, board))) {
      const r = await q.query(
        `insert into event (board_id, proposal_id, type, source, data)
         values ($1, $2, 'proposal_idled', 'direct', $3)
         on conflict (proposal_id) where type = 'proposal_idled' do nothing
         returning id`,
        [board.id, p.id, JSON.stringify({ min: p.min_count ?? 4 })],
      );
      idled += r.rows.length;
    }
  }
  // Linked events are read again once a day (loop-group-event-links, design D6). The work above is done and is reported whatever happens here.
  try {
    await rereadLinkedEvents(q);
  } catch (error) { report('cron daily: linked events', error); }
  // Ties age a little each day, and groups are found from them (openspec browser-agent-cross-service, design D8, D10).
  try {
    await rebuildTies(q);
    await suggestGroups(q);
  } catch (error) { report('cron daily: ties and groups', error); }
  // Group profiles are worked out again from what each group did (openspec people-graph, D4).
  try {
    await deriveAll(q);
  } catch (error) { report('cron daily: group profiles', error); }
  // Deletions whose 30 days are up are purged, and condition words 90 days after their plan closed (openspec member-control D7, D8).
  try {
    await purgeDueDeletions(q);
    await purgeConditionWords(q);
  } catch (error) { report('cron daily: member-control purges', error); }
  return Response.json({ idled });
}
