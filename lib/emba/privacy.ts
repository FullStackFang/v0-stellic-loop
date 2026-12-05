import 'server-only';
import {z} from 'zod';
import type {Db,Q} from '../db';
import type {Principal} from './access';
import {audit,requireFirstParty} from './consent';
import {revokeActivityEligibility} from './activities';
import {EmbaError} from './errors';
import {releaseOnDeparture} from './team-records';

// Authentication time is a trusted provider claim, never a browser form value.
async function reauthenticated(q:Q,p:Principal) {
 await requireFirstParty(q,p);
 const at=p.authenticatedAt,now=Date.now();
 if(at===null||!Number.isFinite(at)||at>now||now-at>5*60*1000)throw new EmbaError('forbidden');
}

/** EMBA pilot export. Explicit columns keep other people's IDs out of dependencies. */
export async function exportPersonalData(db:Db,p:Principal) {
 return db.tx(async q=>{
  await reauthenticated(q,p);
  const own=async(sql:string)=>(await q.query(sql,[p.personId])).rows;
  const profile=await own('select name,phone from person where id=$1');
  const memory=await own('select m.id,m.kind,m.org_id,m.loop_id,m.current_version,v.version,v.text,v.category,v.place,v.strength,v.confidence,v.evidence_count,v.status,v.starts_at,v.ends_at,v.confirmed_at from emba_memory m join emba_memory_version v on v.memory_id=m.id and v.person_id=m.person_id where m.person_id=$1');
  const feedback=await own('select activity_id,version,attendance,assessment,memory_id,basis_version,updated_at from emba_feedback where person_id=$1');
  const commitments=await own('select activity_id,revision,min_others,status,disclose_name from emba_commitment where person_id=$1');
  const leases=await own('select id,client_id,actions,org_id,loop_id,created_at,expires_at,revoked_at from emba_lease where person_id=$1');
  const inbox=await own('select activity_id,revision,event_version,kind,created_at,acknowledged_at from emba_inbox where person_id=$1');
  const events=await own('select action,at,outcome,client_id from emba_audit where person_id=$1');
  // Shared publications remain organization-owned. Export only this person's
  // operation receipts: no withdrawn text, old versions or other authors' data.
  const groupMemoryReceipts=await own('select o.operation_id,o.record_id,o.version,o.client_id,m.status from emba_group_memory_operation o join emba_group_memory m on m.id=o.record_id where o.person_id=$1');
  // Team records: receipts, the claims this person holds or recorded, and their handle. No record text.
  const teamReceipts=await own('select o.operation_id,o.org_id,o.loop_id,r.number,r.kind,o.client_id,o.at from emba_team_operation o join emba_team_record r on r.id=o.record_id where o.person_id=$1 order by o.at');
  const teamClaims=await own(`select r.org_id,r.loop_id,r.number,r.claim_status,to_char(r.due_on,'YYYY-MM-DD') as due_on,r.owner_id=$1 as owner,coalesce(r.author_id=$1,false) as recorder,r.created_at from emba_team_record r where r.kind='claim' and (r.owner_id=$1 or r.author_id=$1) order by r.org_id,r.loop_id,r.number`);
  const handles=await own('select org_id,handle from emba_member_handle where person_id=$1 order by org_id');
  // Club events: the events this person marked interest in, and how each mark arrived.
  const eventInterests=await own('select i.org_id,i.loop_id,e.slug,e.name,i.route,i.client_id,i.at from emba_event_interest i join emba_team_event e on e.id=i.event_id where i.person_id=$1 order by i.at');
  // Asks: the questions this person asked, and their own answers. Nobody else's answers.
  const asks=await own("select k.org_id,k.loop_id,k.number,k.question,k.kind,k.reveal,k.client_id,k.created_at,k.closes_at,k.closed_at,(select array_agg(o.label order by o.position) from emba_ask_option o where o.ask_id=k.id) as options from emba_ask k where k.asker_id=$1 order by k.created_at");
  const askAnswers=await own("select k.org_id,k.loop_id,k.number,k.question,(select array_agg(o.label order by o.position) from emba_ask_option o where o.ask_id=k.id and o.position=any(a.choices)) as chose,a.body,a.route,a.client_id,a.at from emba_ask_answer a join emba_ask k on k.id=a.ask_id where a.person_id=$1 order by a.at");
  // Reach: how each team may reach this person, a linked WhatsApp number, and the messages Loopd sent them. No message text is stored.
  const reachChoices=await own('select org_id,loop_id,way,at from emba_reach_choice where person_id=$1 order by org_id,loop_id');
  const whatsappNumber=await own('select phone,linked_at,stopped_at from emba_whatsapp_number where person_id=$1');
  const messages=await own('select org_id,loop_id,kind,state,way,created_at,sent_at from emba_reach_message where person_id=$1 order by created_at');
  // Trip: this person's stated travel, the ideas they proposed (those they are in on are among eventInterests), and whether they hold a calendar feed address. The address itself is a secret and is not exported.
  const travel=await own('select org_id,loop_id,arrives_at,arrives_timed,arrives_place,arrives_flight,departs_at,departs_timed,departs_place,departs_flight,stay,client_id,changed_at from emba_travel where person_id=$1 order by org_id,loop_id');
  const ideas=await own('select org_id,loop_id,slug,name,state,needed,starts_at,place,created_at from emba_team_event where proposer_id=$1 order by created_at');
  const calendarFeeds=await own('select org_id,loop_id,created_at from emba_calendar_feed where person_id=$1 order by org_id,loop_id');
  // Events from other services and the codes joined to the person (openspec browser-agent-cross-service).
  const agent=!!(await q.query<{ok:boolean}>("select to_regclass('campus_tie') is not null as ok")).rows[0]?.ok;
  const serviceEvents=agent?await own('select l.title,l.starts_at,a.service,a.status,a.first_seen,a.last_seen,a.checked_in_at,a.hidden_at from campus_attendance a join campus_listing l on l.id=a.listing_id where a.person_id=$1 order by l.starts_at'):[];
  const joinedCodes=agent?await own('select service,at from campus_code_claim where person_id=$1'):[];
  await audit(q,p,'privacy:export');
  return {scope:'emba-pilot' as const,profile,memory,feedback,commitments,leases,inbox,audit:events,groupMemoryReceipts,teamReceipts,teamClaims,handles,eventInterests,asks,askAnswers,reachChoices,whatsappNumber,messages,travel,ideas,calendarFeeds,serviceEvents,joinedCodes};
 });
}

async function purge(q:Q,personId:string) {
 await q.query('select id from person where id=$1 for update',[personId]);
 await q.query('insert into emba_deletion_tombstone(person_id) values($1) on conflict do nothing',[personId]);
 await q.query('update emba_identity set revoked_at=clock_timestamp() where person_id=$1',[personId]);
 await q.query('update emba_lease set revoked_at=clock_timestamp() where person_id=$1',[personId]);
 // Include creator attribution and commitments from every revision. The later
 // cleanup updates historical dependencies too, so it must not acquire an
 // earlier activity after the eligibility hook has locked a later one.
 await q.query(`select a.id from emba_activity a where a.creator_id=$1 or exists(
  select 1 from emba_commitment c where c.activity_id=a.id
  and (c.person_id=$1 or $1=any(c.requires))) order by a.id for update of a`,[personId]);
 await revokeActivityEligibility(q,personId);
 // Suspend before removing the deleted dependency: never silently weaken a live condition.
 await q.query("update emba_commitment set status=case when status in ('active','satisfied') then 'suspended' else status end,requires=array_remove(requires,$1::uuid) where $1=any(requires)",[personId]);
 await q.query('update emba_resolution_outcome set person_id=null where person_id=$1',[personId]);
 await q.query('update emba_activity set creator_id=null where creator_id=$1',[personId]);
 // Sources belong to the organization. Attribution is erased; source text is retained.
 await q.query('update emba_document_version set uploaded_by=null where uploaded_by=$1',[personId]);
 await q.query('update emba_announcement_key set registered_by=null where registered_by=$1',[personId]);
 await q.query('update emba_team_event set created_by=null where created_by=$1',[personId]);
 // Team records stay with the team and keep their author link (shown as a former teammate). What the
 // person was holding is let go, and every other trace of them in the team's history is unlinked.
 await releaseOnDeparture(q,personId,{actorId:null});
 // Their open ideas have lapsed and their plans passed to organizers; what is left of them on ended ideas is unlinked.
 await q.query('update emba_team_event set proposer_id=null where proposer_id=$1',[personId]);
 await q.query("update emba_team_record set owner_id=null where owner_id=$1 and kind='claim' and claim_status in ('done','released','declined')",[personId]);
 await q.query('update emba_team_record_version set edited_by=null where edited_by=$1',[personId]);
 await q.query('update emba_team_conflict set flagged_by=null where flagged_by=$1',[personId]);
 await q.query('update emba_team_brief set edited_by=null where edited_by=$1',[personId]);
 // Asks and the answers kept on closed asks stay with the team and lose their link to the person.
 await q.query('update emba_ask set asker_id=null where asker_id=$1',[personId]);
 await q.query('update emba_ask_answer set person_id=null where person_id=$1',[personId]);
 await q.query('update emba_team_change set actor_id=null where actor_id=$1',[personId]);
 await q.query('update emba_team_change set subject_id=null where subject_id=$1',[personId]);
 await q.query('update emba_team_conflict_report set person_id=null,client_id=null where person_id=$1',[personId]);
 await q.query('delete from emba_dependency_consent where target_id=$1 or requester_id=$1',[personId]);
 await q.query('delete from emba_invitation where issued_by=$1 or accepted_by=$1',[personId]);
 for(const table of ['emba_feedback','emba_feedback_operation','emba_memory','emba_document_operation','emba_group_memory_operation','emba_team_operation','emba_team_write','emba_event_interest','emba_event_decline','emba_waiting_shown','emba_reach_choice','emba_reach_message','emba_travel','emba_calendar_feed','emba_whatsapp_optin','emba_whatsapp_number','emba_connector_call','emba_connector_session','emba_connect_view','emba_commitment','emba_activity_operation','emba_confirmation','emba_inbox','emba_inbox_cursor','emba_lease','emba_member_handle','emba_membership','emba_identity']) {
  await q.query(`delete from ${table} where person_id=$1`,[personId]);
 }
 // The campus screen: where they were placed, what they were in for and checked in on, their invites. Plans they posted that are still to come are cancelled.
 await q.query("update campus_listing set cancelled_at=coalesce(cancelled_at,clock_timestamp()) where posted_by=$1 and origin='member' and starts_at>clock_timestamp()",[personId]);
 await q.query('update campus_listing set posted_by=null where posted_by=$1',[personId]);
 await q.query('update campus_outing set started_by=null where started_by=$1',[personId]);
 await q.query('update campus_reward_use set person_id=null where person_id=$1 and outing_id is not null',[personId]);
 await q.query('delete from campus_reward_use where person_id=$1',[personId]);
 await q.query('delete from campus_invite where inviter_id=$1 or invitee_id=$1',[personId]);
 for(const table of ['campus_outing_member','campus_person','campus_face','campus_custom_picture', 'campus_custom_face']) await q.query(`delete from ${table} where person_id=$1`,[personId]);
 // Events from other services, joined codes and ties (openspec browser-agent-cross-service, attendance-consent "Deletion cascades").
 if((await q.query<{ok:boolean}>("select to_regclass('campus_tie') is not null as ok")).rows[0]?.ok){
  await q.query("update campus_listing l set hidden_at=coalesce(l.hidden_at,clock_timestamp()) where l.origin='service' and exists(select 1 from campus_attendance a where a.listing_id=l.id and a.person_id=$1) and not exists(select 1 from campus_attendance a where a.listing_id=l.id and a.person_id<>$1 and a.hidden_at is null)",[personId]);
  await q.query("delete from campus_tie where a=$2 or b=$2 or a in (select code from campus_code_claim where person_id=$1) or b in (select code from campus_code_claim where person_id=$1)",[personId,String(personId)]);
  await q.query("delete from campus_guest_code where code in (select code from campus_code_claim where person_id=$1)",[personId]);
  for(const table of ['campus_attendance','campus_attendance_change','campus_code_claim','campus_code_claim_refused','campus_consent','campus_group_suggestion_member']) await q.query(`delete from ${table} where person_id=$1`,[personId]);
 }
 // No stable participant pseudonym is retained in plan history or audit output.
 await q.query('update emba_audit set person_id=null,client_id=null,resource_id=null,lease_id=null where person_id=$1',[personId]);
}

/** Deletes EMBA records only. The shared legacy board identity remains. */
export async function deletePersonalData(db:Db,p:Principal) {
 return db.tx(async q=>{
  await q.query('select id from person where id=$1 for update',[p.personId]);
  await reauthenticated(q,p);
  await audit(q,p,'privacy:delete');
  if(p.verifiedEmail)await q.query('delete from emba_invitation where recipient_email=$1',[p.verifiedEmail]);
  await purge(q,p.personId);
  return {scope:'emba-pilot' as const,deleted:true as const,retained:['shared-public-board-identity','organization-publications'] as const};
 });
}

/** Trusted offline restore hook. Supply the external durable ledger BEFORE enabling readers/workers. */
export async function applyDeletionTombstones(db:Db,personIds:readonly string[]) {
 z.array(z.uuid()).parse(personIds);
 await db.tx(async q=>{
  for(const id of personIds)await q.query('insert into emba_deletion_tombstone(person_id) values($1) on conflict do nothing',[id]);
  const {rows}=await q.query<{person_id:string}>('select person_id from emba_deletion_tombstone order by person_id');
  for(const {person_id} of rows)await purge(q,person_id);
 });
}

/** Semantic capability expiry only. No audit/history/backup retention policy is implied. */
export async function expirePrivacyCapabilities(db:Db) {
 await db.tx(async q=>{
  for(const table of ['emba_confirmation','emba_lease','emba_inbox_cursor']) await q.query(`delete from ${table} where expires_at<=clock_timestamp()`);
 });
}
