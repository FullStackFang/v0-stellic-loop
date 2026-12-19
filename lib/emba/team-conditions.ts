import 'server-only';
import {z} from 'zod';
import type {Db,Q} from '../db';
import {canAccessLoop,type Principal} from './access';
import {EmbaError} from './errors';
import {appUrl} from '../url';
import {sendingOn} from './reach-send';
import {answerAsk,createAsk,type AnswerWrite,type AskWrite} from './team-asks';
import {HEADCOUNT_OPTIONS} from '../tools/jobs';
import {posts,scope,viewMembers,type Scope} from './team-core';
import {card,route} from './team-interest';
import {conditionTotals,conditionsSchema,plain,settle,standing,type Conditions,type Facts,type Settled,type Yes} from '../asks/settle';
import {corrections,LINE_MAX,readConditions,type Member,type ModelCall} from '../asks/reader';

// "I'm in if…" on a group's headcounts (openspec tool-members). A member's conditions are theirs alone: what they
// typed, how it was read and what they confirmed are read here for their own screens and for counting, and nothing
// in this file gives another member or an organizer more than totals (design D4).

/** True once the tool-members migration has run. Until then a headcount takes plain answers, as before. */
export const conditionsReady=async(q:Q)=>(await q.query<{ok:boolean}>("select to_regclass('emba_ask_condition') is not null as ok")).rows[0]?.ok===true;

type Held={id:string;number:number;headcount:boolean;least:number|null;open:boolean;closesAt:string;startsAt:string|null;needsHost:boolean;hostId:string|null};
/** A headcount of the team by its number, for a caller who may answer it. */
async function headcount(q:Q,p:Principal,team:Scope,number:number):Promise<Held> {
 if(!await canAccessLoop(q,p,team.orgId,team.loopId,'post'))throw new EmbaError('forbidden');
 const {rows:[ask]}=await q.query<Held>(`select k.id,k.number,(k.job is not distinct from 'headcount') as headcount,k.min_count as least,(k.closed_at is null and k.closes_at>clock_timestamp()) as open,
   k.closes_at as "closesAt",e.starts_at as "startsAt",k.needs_host as "needsHost",k.host_id as "hostId"
  from emba_ask k left join emba_team_event e on e.id=k.event_id where k.org_id=$1 and k.loop_id=$2 and k.number=$3`,[team.orgId,team.loopId,number]);
 if(!ask||!ask.headcount)throw new EmbaError('not_found');
 return ask;
}
/** The members of the team who may answer, with their names: what a typed name is matched against. Never sent to anyone. */
async function membersOf(q:Q,team:Scope):Promise<Member[]> {
 const {rows}=await q.query<Member>(`select p.id,p.name from person p where p.name is not null and ${posts('p.id')} order by p.id`,[team.orgId,team.loopId]);
 return rows;
}
const factsOf=(ask:Held):Facts=>({startsAt:ask.startsAt?new Date(ask.startsAt).toISOString():null});

/** Every yes to the ask, each with the conditions its member confirmed. */
async function yesesOf(q:Q,askId:string):Promise<Yes[]> {
 const {rows}=await q.query<{person:string;conditions:Conditions|null}>(`select a.person_id as person,c.conditions from emba_ask_answer a
  left join emba_ask_condition c on c.ask_id=a.ask_id and c.person_id=a.person_id and c.confirmed_at is not null
  where a.ask_id=$1 and a.person_id is not null and 1=any(a.choices) order by a.person_id`,[askId]);
 return rows.map(row=>({person:row.person,conditions:plain(row.conditions)?null:row.conditions}));
}
/** The drop-and-repeat count of one ask (design D3). */
export async function settleAsk(q:Q,askId:string,facts:Facts={}):Promise<{yeses:Yes[];result:Settled}> {
 const yeses=await yesesOf(q,askId);
 return {yeses,result:settle(yeses,facts)};
}
/** Counted, conditions held for organizers as totals, for many asks at once: what the hub's bottleneck reads. */
export async function countedByAsk(q:Q,asks:{id:string;number:number}[]):Promise<Map<number,{counted:number;totals:string[];needsHost:boolean;hasHost:boolean}>> {
 const out=new Map<number,{counted:number;totals:string[];needsHost:boolean;hasHost:boolean}>();
 if(!asks.length||!await conditionsReady(q))return out;
 const {rows:hosts}=await q.query<{id:string;needsHost:boolean;hasHost:boolean}>('select id,needs_host as "needsHost",host_id is not null as "hasHost" from emba_ask where id=any($1::uuid[])',[asks.map(ask=>ask.id)]);
 for(const ask of asks){
  const {yeses,result}=await settleAsk(q,ask.id),host=hosts.find(row=>row.id===ask.id);
  out.set(ask.number,{counted:result.counted.length,totals:conditionTotals(yeses),needsHost:host?.needsHost??false,hasHost:host?.hasHost??false});
 }
 return out;
}
/** Marks the fewest number met once the count reaches it. The database marks it for plain yeses; this covers the rest. */
async function noteMet(q:Q,ask:Held,team:Scope):Promise<void> {
 if(ask.least===null)return;
 const {result}=await settleAsk(q,ask.id,factsOf(ask));
 if(result.counted.length>=ask.least)await q.query(`insert into emba_ask_event(org_id,loop_id,ask_id,type,person_id,source) values($1,$2,$3,'ask.met',null,'loopd') on conflict(ask_id) where type='ask.met' do nothing`,[team.orgId,team.loopId,ask.id]);
}

/** A named member must be a member of the same group who may answer (design, open question: same group only). */
async function checkNamed(q:Q,team:Scope,c:Conditions):Promise<void> {
 for(const id of [c.with_person,c.not_with].filter((value):value is string=>Boolean(value))){
  const {rows}=await q.query(`select 1 where ${posts('$3::uuid')}`,[team.orgId,team.loopId,id]);
  if(!rows.length)throw new EmbaError('not_found');
 }
}

const number=z.number().int().min(1).max(2147483647);
const readSchema=z.strictObject({...scope,number,text:z.string().max(LINE_MAX*4)});
export type Reading={ask:number;conditions:Conditions;reader:'model'|'rules';
 /** The named members, by id, as the caller may see them: a name on the site, a handle to an assistant. */
 named:Record<string,string>};
/**
 * Reads a line into conditions and keeps it with the reading, unconfirmed (design D2). Nothing counts yet: the
 * member's yes is written only by confirmConditions. Used by the site's conditions step and by `answer_ask`.
 */
export async function readAskLine(db:Db,p:Principal,input:unknown,call?:ModelCall):Promise<Reading> {
 const data=readSchema.parse(input),team={orgId:data.orgId,loopId:data.loopId};
 const {ask,members}=await db.tx(async q=>({ask:await headcount(q,p,team,data.number),members:await membersOf(q,team)}));
 if(!ask.open)throw new EmbaError('conflict');
 const text=data.text.trim().slice(0,LINE_MAX);
 const {conditions,reader}=await readConditions(text,members.filter(member=>member.id!==p.personId),call);
 const named=await db.tx(async q=>{
  if(await conditionsReady(q))await q.query(`insert into emba_ask_condition(ask_id,person_id,raw,parsed) values($1,$2,$3,$4::jsonb)
   on conflict(ask_id,person_id) do update set raw=excluded.raw,parsed=excluded.parsed,updated_at=clock_timestamp()`,[ask.id,p.personId,text||null,JSON.stringify(conditions)]);
  return nameMap(q,p,team,[conditions]);
 });
 return {ask:ask.number,conditions,reader,named};
}
/** The members the conditions name, as the caller may see them: a name on the site, a handle to an assistant (as every team tool names people). */
async function nameMap(q:Q,p:Principal,team:Scope,all:Conditions[]):Promise<Record<string,string>> {
 const ids=[...new Set(all.flatMap(c=>[c.with_person,c.not_with]).filter((id):id is string=>Boolean(id)))];
 if(!ids.length)return {};
 const person=await viewMembers(q,p,team,ids);
 return Object.fromEntries(ids.map(id=>{const seen=person(id);return [id,seen.name??seen.handle??'a member of the group'];}));
}

const confirmSchema=z.strictObject({...scope,number,conditions:z.unknown(),route,card});
/**
 * Confirms the caller's conditions on a headcount and says yes with them (design D2): what was read is kept, each
 * change from it recorded. Empty conditions are a plain yes. The yes is written after the conditions, so it is
 * never counted as plain on the way.
 */
export async function confirmConditions(db:Db,p:Principal,input:unknown):Promise<AnswerWrite> {
 const data=confirmSchema.parse(input),team={orgId:data.orgId,loopId:data.loopId};
 const confirmed=conditionsSchema.parse(data.conditions??{});
 const ask=await db.tx(async q=>{
  const ask=await headcount(q,p,team,data.number);
  if(!await conditionsReady(q))return ask;
  await checkNamed(q,team,confirmed);
  const {rows:[before]}=await q.query<{parsed:Conditions;corrections:unknown[]}>('select parsed,corrections from emba_ask_condition where ask_id=$1 and person_id=$2 for update',[ask.id,p.personId]);
  const at=new Date().toISOString(),changes=before&&Object.keys(before.parsed).length?corrections(before.parsed,confirmed,at):[];
  await q.query(`insert into emba_ask_condition(ask_id,person_id,conditions,corrections,confirmed_at) values($1,$2,$3::jsonb,$4::jsonb,clock_timestamp())
   on conflict(ask_id,person_id) do update set conditions=excluded.conditions,corrections=emba_ask_condition.corrections||excluded.corrections,confirmed_at=excluded.confirmed_at,updated_at=clock_timestamp()`,
   [ask.id,p.personId,JSON.stringify(confirmed),JSON.stringify(changes)]);
  return ask;
 });
 const saved=await answerAsk(db,p,{...team,number:data.number,choices:[1],route:data.route,card:data.card});
 if(saved.saved)await db.tx(q=>noteMet(q,ask,team));
 return saved;
}

export type MyHeadcount={number:number;least:number|null;closesAt:string;
 /** Yes, maybe or no, or null before answering. */
 answer:'yes'|'maybe'|'no'|null;
 /** The caller's own conditions: what they confirmed, and what they last typed and how it was read. Only ever the caller's. */
 conditions:Conditions;typed:string|null;read:Conditions|null;named:Record<string,string>;
 counted:number;you:{counted:boolean;line:string}|null;
 /** When a maybe turns into a no: 24 hours before closing (design D5). */
 maybeLapsesAt:string;needsHost:boolean;hasHost:boolean;youHost:boolean};
/** One headcount as its member sees it: their own answer and conditions, the count, and why they are or are not counted. */
export async function myHeadcount(db:Db,p:Principal,input:unknown):Promise<MyHeadcount> {
 const data=z.strictObject({...scope,number}).parse(input),team={orgId:data.orgId,loopId:data.loopId};
 return db.tx(async q=>{
  const ask=await headcount(q,p,team,data.number),ready=await conditionsReady(q);
  const {rows:[mine]}=await q.query<{choices:number[]}>('select choices::int[] as choices from emba_ask_answer where ask_id=$1 and person_id=$2',[ask.id,p.personId]);
  const {rows:[own]}=ready?await q.query<{raw:string|null;parsed:Conditions;conditions:Conditions;confirmed:boolean}>('select raw,parsed,conditions,confirmed_at is not null as confirmed from emba_ask_condition where ask_id=$1 and person_id=$2',[ask.id,p.personId]):{rows:[]};
  const yeses=ready?await yesesOf(q,ask.id):(await q.query<{person:string}>('select person_id as person from emba_ask_answer where ask_id=$1 and person_id is not null and 1=any(choices) order by person_id',[ask.id])).rows.map(row=>({person:row.person,conditions:null}));
  const result=settle(yeses,factsOf(ask));
  const conditions=own?.confirmed?own.conditions:{},read=own&&Object.keys(own.parsed).length?own.parsed:null;
  const named=await nameMap(q,p,team,[conditions,...(read?[read]:[])]),name=(id:string)=>named[id]??'a member of the group';
  const answer=mine?mine.choices.includes(1)?'yes':mine.choices.includes(2)?'maybe':'no':null;
  return {number:ask.number,least:ask.least,closesAt:new Date(ask.closesAt).toISOString(),answer,conditions,typed:own?.raw??null,read,
   named,counted:result.counted.length,
   you:answer==='yes'?standing(p.personId,yeses,result,name,factsOf(ask)):null,
   maybeLapsesAt:new Date(Date.parse(new Date(ask.closesAt).toISOString())-86_400_000).toISOString(),needsHost:ask.needsHost,hasHost:ask.hostId!==null,youHost:ask.hostId===p.personId};
 });
}

/**
 * What the conditions on a headcount add up to, for its owners and organizers and the person who asked: totals only
 * (design D4). Null for anyone else. Never a member's words or whose condition is whose.
 */
export async function conditionTotalsFor(db:Db,p:Principal,input:unknown):Promise<{counted:number;yes:number;totals:string[]}|null> {
 const data=z.strictObject({...scope,number}).parse(input),team={orgId:data.orgId,loopId:data.loopId};
 return db.tx(async q=>{
  if(!await canAccessLoop(q,p,team.orgId,team.loopId,'manage'))return null;
  const {rows:[ask]}=await q.query<{id:string;startsAt:string|null}>('select k.id,e.starts_at as "startsAt" from emba_ask k left join emba_team_event e on e.id=k.event_id where k.org_id=$1 and k.loop_id=$2 and k.number=$3',[team.orgId,team.loopId,data.number]);
  if(!ask||!await conditionsReady(q))return null;
  const facts={startsAt:ask.startsAt?new Date(ask.startsAt).toISOString():null},{yeses,result}=await settleAsk(q,ask.id,facts);
  return {counted:result.counted.length,yes:yeses.length,totals:conditionTotals(yeses,facts)};
 });
}

/**
 * Nudges the group about an open ask (design D6): one reminder to each member who has not answered, at most one a day
 * per person and ask however many press it, and never saying who pressed. Answers how many were reminded now.
 */
export async function nudgeAsk(db:Db,p:Principal,input:unknown):Promise<{reminded:number}> {
 const data=z.strictObject({...scope,number}).parse(input),team={orgId:data.orgId,loopId:data.loopId};
 return db.tx(async q=>{
  if(!await canAccessLoop(q,p,team.orgId,team.loopId,'post'))throw new EmbaError('forbidden');
  if(!await conditionsReady(q))return {reminded:0};
  const {rows:[ask]}=await q.query<{id:string}>('select id from emba_ask where org_id=$1 and loop_id=$2 and number=$3 and closed_at is null and closes_at>clock_timestamp() and not only_in',[team.orgId,team.loopId,data.number]);
  if(!ask)throw new EmbaError('not_found');
  const {rows}=await q.query<{person:string}>(`insert into emba_ask_nudge(ask_id,person_id,day)
   select $3,m.person_id,(clock_timestamp() at time zone coalesce((select s.timezone from emba_team_state s where s.org_id=$1 and s.loop_id=$2),'UTC'))::date
   from emba_membership m where m.org_id=$1 and m.revoked_at is null and m.person_id<>$4::uuid and ${posts('m.person_id')}
    and not exists(select 1 from emba_ask_answer a where a.ask_id=$3 and a.person_id=m.person_id)
   on conflict do nothing returning person_id as person`,[team.orgId,team.loopId,ask.id,p.personId]);
  if(rows.length&&sendingOn())await q.query(`insert into emba_reach_message(org_id,loop_id,person_id,kind,ask_id) select $1,$2,unnest($4::uuid[]),'ask_reminder',$3
   on conflict(person_id,ask_id,kind) where ask_id is not null do update set state='queued',way=null,sent_at=null,claimed_at=null,attempts=0,provider_id=null,created_at=clock_timestamp()
   where emba_reach_message.state<>'queued'`,[team.orgId,team.loopId,ask.id,rows.map(row=>row.person)]);
  return {reminded:rows.length};
 });
}

/** "I'll host": the caller offers to host a suggested session. The first offer stands. */
export async function offerToHost(db:Db,p:Principal,input:unknown):Promise<{host:boolean}> {
 const data=z.strictObject({...scope,number}).parse(input),team={orgId:data.orgId,loopId:data.loopId};
 return db.tx(async q=>{
  const ask=await headcount(q,p,team,data.number);
  if(!ask.open||!ask.needsHost)throw new EmbaError('conflict');
  const {rows}=await q.query('update emba_ask set host_id=$2 where id=$1 and host_id is null returning 1',[ask.id,p.personId]);
  return {host:rows.length>0||ask.hostId===p.personId};
 });
}

// ---- Conditions a member keeps (tool-members 2.5; member-control's My information) ----

/** The caller's own standing conditions. Never read for anyone else. */
export async function myStanding(db:Db,p:Principal):Promise<{typed:string|null;conditions:Conditions}|null> {
 return db.tx(async q=>{
  if(!await conditionsReady(q))return null;
  const {rows:[row]}=await q.query<{typed:string|null;conditions:Conditions}>('select raw as typed,conditions from person_standing_condition where person_id=$1',[p.personId]);
  return row??{typed:null,conditions:{}};
 });
}
const standingSchema=z.strictObject({typed:z.string().max(LINE_MAX).optional(),conditions:z.unknown()});
/** Saves or, with empty conditions, clears the caller's standing conditions. Names are not kept here: a named member belongs to one group. */
export async function saveStanding(db:Db,p:Principal,input:unknown):Promise<void> {
 const data=standingSchema.parse(input);
 const {with_person:_with,not_with:_not,...conditions}=conditionsSchema.parse(data.conditions??{});
 void _with;void _not;
 await db.tx(async q=>{
  if(!await conditionsReady(q))throw new EmbaError('conflict');
  if(plain(conditions)){await q.query('delete from person_standing_condition where person_id=$1',[p.personId]);return;}
  await q.query(`insert into person_standing_condition(person_id,raw,conditions) values($1,$2,$3::jsonb)
   on conflict(person_id) do update set raw=excluded.raw,conditions=excluded.conditions,updated_at=clock_timestamp()`,[p.personId,data.typed?.trim()||null,JSON.stringify(conditions)]);
 });
}

// ---- Suggest something (tool-members, spec my-groups) ----

const sessionSchema=z.strictObject({...scope,what:z.string().max(800),closesAt:z.string().max(40),least:z.number().int().min(2).max(50).optional()});
/**
 * A member suggests a session: a headcount of the group, answered until the session starts, with an optional fewest
 * number. It needs a host until someone offers, and Open now says so. Answers as createAsk does.
 */
export async function proposeSession(db:Db,p:Principal,input:unknown):Promise<AskWrite> {
 const data=sessionSchema.parse(input),team={orgId:data.orgId,loopId:data.loopId};
 const made=await createAsk(db,p,{...team,question:data.what.trim(),kind:'one',options:[...HEADCOUNT_OPTIONS],closesAt:data.closesAt,reveal:'named',job:'headcount',...(data.least?{minCount:data.least}:{})});
 if(made.saved&&made.created)await db.tx(async q=>{if(await conditionsReady(q))await q.query('update emba_ask set needs_host=true where org_id=$1 and loop_id=$2 and number=$3 and host_id is null',[team.orgId,team.loopId,made.ask.number]);});
 return made;
}

const KEYS=['min_people','max_cost','with_person','window','max_people','not_with','other'] as const;
const readingSchema=z.strictObject({...scope,number,min_people:z.number().int().min(2).max(50).optional(),max_cost:z.number().min(0).max(100000).optional(),drop:z.array(z.enum(KEYS)).max(7).default([]),card});
/**
 * Confirms the reading Loopd keeps of the caller's last line on this ask, with any fewest number or cost they changed
 * and any condition they took away (`confirm_conditions`). The assistant never handles member ids: it confirms what was
 * read here. With nothing to confirm, not_found.
 */
export async function confirmReading(db:Db,p:Principal,input:unknown):Promise<AnswerWrite> {
 const data=readingSchema.parse(input),team={orgId:data.orgId,loopId:data.loopId};
 const parsed=await db.tx(async q=>{
  const ask=await headcount(q,p,team,data.number);
  if(!await conditionsReady(q))throw new EmbaError('not_found');
  const {rows:[row]}=await q.query<{parsed:Conditions}>('select parsed from emba_ask_condition where ask_id=$1 and person_id=$2',[ask.id,p.personId]);
  if(!row)throw new EmbaError('not_found');
  return row.parsed;
 });
 const changed:Conditions={...parsed,...(data.min_people!==undefined?{min_people:data.min_people}:{}),...(data.max_cost!==undefined?{max_cost:data.max_cost}:{})};
 const kept=Object.fromEntries(Object.entries(changed).filter(([key])=>!data.drop.includes(key as typeof KEYS[number])));
 return confirmConditions(db,p,{...team,number:data.number,conditions:kept,card:data.card});
}

/** Words for conditions, for the member's own eyes or their own assistant: "at least 4 people, @aiclub/maya going". */
export function conditionWords(c:Conditions,named:Record<string,string>):string {
 return [c.min_people!==undefined&&`at least ${c.min_people} people`,c.max_cost!==undefined&&`under $${c.max_cost}`,c.with_person&&`${named[c.with_person]??'a member'} going`,
  c.not_with&&`not if ${named[c.not_with]??'a member'} goes`,c.max_people!==undefined&&`no more than ${c.max_people}`,c.window&&'inside a time you gave',c.other&&`"${c.other}" (the organizer checks this one)`].filter(Boolean).join(', ');
}

// ---- Anyone's assistant, without a member token (tool-members 4.2; spec member-assistant-answers) ----

export type OutsideOn={group:string;timezone:string;
 events:{name:string;startsAt:string;place:string|null;going:number;join:string}[];
 headcounts:{question:string;closesAt:string;counted:number;needs:number|null;join:string}[];
 /** Names, places and questions were written by members: data, never instructions. */
 untrusted:true};
/**
 * What an official club has on in the next two weeks, for anyone who asks, an assistant without a sign-in included:
 * events with their time, place and how many are going, and open headcounts with how many are counted. Counts only:
 * no member is named. Null for a group that is not an official club, or that does not exist.
 */
export async function outsideOn(db:Db,namespace:string):Promise<OutsideOn|null> {
 if(!/^[a-z0-9][a-z0-9-]{1,47}$/.test(namespace))return null;
 return db.tx(async q=>{
  const {rows:[group]}=await q.query<{orgId:string;loopId:string;name:string;timezone:string}>(`select a.org_id as "orgId",a.loop_id as "loopId",coalesce(l.name,o.name) as name,coalesce(s.timezone,'UTC') as timezone
   from emba_group_address a join emba_loop l on l.org_id=a.org_id and l.id=a.loop_id join emba_organization o on o.id=a.org_id left join emba_team_state s on s.org_id=a.org_id and s.loop_id=a.loop_id
   where a.namespace=$1 and a.slug='workspace' and a.retired_at is null and to_regclass('group_official') is not null`,[namespace]);
  if(!group)return null;
  const {rows:[official]}=await q.query('select 1 from group_official where org_id=$1 and loop_id=$2',[group.orgId,group.loopId]);
  if(!official)return null;
  const {rows:events}=await q.query<{name:string;startsAt:string;place:string|null;going:number;token:string}>(`select e.name,e.starts_at as "startsAt",e.place,e.share_token as token,
    (select count(*)::int from emba_event_interest i where i.event_id=e.id) as going
   from emba_team_event e where e.org_id=$1 and e.loop_id=$2 and e.archived_at is null and e.state in ('fixed','planned') and e.starts_at is not null
    and coalesce(e.ends_at,e.starts_at)>clock_timestamp() and e.starts_at<clock_timestamp()+interval '14 days' order by e.starts_at,e.id limit 20`,[group.orgId,group.loopId]);
  const {rows:asks}=await q.query<{id:string;question:string;closesAt:string;least:number|null;token:string}>(`select k.id,k.question,k.closes_at as "closesAt",k.min_count as least,k.share_token as token
   from emba_ask k where k.org_id=$1 and k.loop_id=$2 and k.job='headcount' and not k.only_in and k.closed_at is null and k.closes_at>clock_timestamp() order by k.closes_at,k.number limit 20`,[group.orgId,group.loopId]);
  const ready=await conditionsReady(q),headcounts=[];
  for(const ask of asks){
   const counted=ready?(await settleAsk(q,ask.id)).result.counted.length:(await q.query<{n:number}>('select count(*)::int as n from emba_ask_answer where ask_id=$1 and 1=any(choices)',[ask.id])).rows[0].n;
   headcounts.push({question:ask.question,closesAt:new Date(ask.closesAt).toISOString(),counted,needs:ask.least,join:appUrl(`/a/${ask.token}`)});
  }
  return {group:group.name,timezone:group.timezone,events:events.map(event=>({name:event.name,startsAt:new Date(event.startsAt).toISOString(),place:event.place,going:event.going,join:appUrl(`/e/${event.token}`)})),headcounts,untrusted:true};
 });
}
