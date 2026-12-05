import 'server-only';
import type { Db } from '../db';
import { agentReady, checkIn, claimOwnCode, consented, hideAttendance, recordAttendance, recordGuests } from './agent';
import { answer, personOfToken } from './ext';

// The extension's sends as the person's agent (openspec browser-agent-cross-service, design D4): POST /api/ext/attendance
// `{ events }`, /api/ext/guests `{ link, codes }`, /api/ext/self `{ service, h }`, /api/ext/unshare `{ listing }` and
// /api/ext/went `{ listing }`; GET /api/ext/consent says whether the person agreed to the words at Connect. Only the extension may call them, with its token. Before the migration, or without the
// consent, each answers `off` and keeps nothing, and the extension stops sending.

export type AgentAct = 'attendance' | 'guests' | 'self' | 'unshare' | 'went' | 'consent';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function handleAgent(db: Db, request: Request, act: AgentAct, now: Date = new Date()): Promise<Response> {
  const origin = request.headers.get('origin');
  if (origin && !origin.startsWith('chrome-extension://')) return answer({ state: 'refused', message: 'Only the Loopd extension can ask this.' }, 403);
  const bearer = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  const personId = await personOfToken(db, bearer, now);
  if (!personId) return answer({ state: 'refused', message: 'Connect the extension to Loopd first.' }, 401);
  if (act === 'consent') return answer({ state: 'ok', consent: await consented(db, personId) });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null ?? {};
  const listing = typeof body.listing === 'string' && UUID.test(body.listing) ? body.listing : null;
  // Hiding is always allowed: it only takes away.
  if (act === 'unshare') {
    if (!listing || !await agentReady(db)) return answer({ state: 'refused', message: 'That event is not there any more.' }, 400);
    await hideAttendance(db, personId, listing, now);
    return answer({ state: 'ok' });
  }
  if (!await consented(db, personId)) return answer({ state: 'off' });
  if (act === 'attendance') return answer({ state: 'ok', kept: await recordAttendance(db, personId, body.events, now) });
  if (act === 'guests') return answer({ state: 'ok', kept: await recordGuests(db, personId, body.link, body.codes, now) });
  if (act === 'self') return answer({ state: 'ok', result: await claimOwnCode(db, personId, body.service, body.h, now) });
  if (!listing) return answer({ state: 'refused', message: 'That event is not there any more.' }, 400);
  return answer({ state: 'ok', went: await checkIn(db, personId, listing, now) });
}
