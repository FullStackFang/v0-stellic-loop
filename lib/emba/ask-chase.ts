import 'server-only';
import type {Q} from '../db';

// A vote that chases itself (openspec tool-gladys, design D1-D3). An ask with `chase` set is reminded by Loopd at the
// open, halfway and 24 hours before it closes, once a day at most per person; an ask may be put to chosen members
// only. Both need tool-gladys's migration: until it has run, every ask behaves as before.

let ready=false;
/** True once tool-gladys's migration has run. Remembered once true: a migration is not undone. */
export async function chaseReady(q:Q):Promise<boolean> {
 if(!ready)ready=(await q.query<{ok:boolean}>("select to_regclass('emba_team_ask_chase') is not null and to_regclass('emba_ask_voter') is not null as ok")).rows[0]?.ok===true;
 return ready;
}
/** SQL: `person` is among the ask's chosen members, or the ask was put to everyone. Only once chaseReady. */
export const chosenSql=(person:string,k='k')=>`(not exists(select 1 from emba_ask_voter chosen_v where chosen_v.ask_id=${k}.id) or exists(select 1 from emba_ask_voter chosen_v where chosen_v.ask_id=${k}.id and chosen_v.person_id=${person}))`;
/** When a chasing ask's halfway reminder is due. */
export const halfwaySql=(k='k')=>`(${k}.created_at+(${k}.closes_at-${k}.created_at)/2)`;
