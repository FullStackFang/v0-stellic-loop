// @vitest-environment node
import {afterAll,afterEach,beforeAll,beforeEach,expect,it,vi} from 'vitest';
import {openTestDb,type TestDb} from '@/test/db';
import {seedEmbaFixture} from '@/test/emba-fixture';
import type {Principal} from '@/lib/emba/access';
import {registerGroupAddress} from '@/lib/emba/groups';
import {drainReach,type Carrier} from '@/lib/emba/reach-send';
import {answerAsk,askResults,createAsk,setAskChase} from '@/lib/emba/team-asks';
import {saveBrief} from '@/lib/emba/team-read';

// Specs: openspec/changes/tool-gladys/specs/tool-vote and group-asks. A vote is an ask Loopd chases: at the open,
// halfway and 24 hours before it closes, once a day at most, naming nobody, until the organizer stops it.
let t:TestDb;
beforeAll(async()=>{t=await openTestDb();});afterAll(async()=>{await t?.close();});beforeEach(async()=>{await t.reset();await t.db.query('delete from emba_deletion_tombstone');});
afterEach(()=>{vi.unstubAllEnvs();});
const on=()=>{vi.stubEnv('LOOP_REACH_SENDING','on');vi.stubEnv('NEXT_PUBLIC_APP_URL','https://loop.test');};
/** A timezone in which it is now about noon, outside the quiet hours. */
const noon=()=>{let offset=12-new Date().getUTCHours();if(offset>12)offset-=24;if(offset<-11)offset+=24;return offset>=0?`Etc/GMT-${offset}`:`Etc/GMT+${-offset}`;};
async function fixture(){
 const f=await seedEmbaFixture(t.db);await t.db.query("update emba_role set role='owner' where person_id=$1",[f.organizer.personId]);
 const root={orgId:f.orgId,loopId:f.rootId};
 await registerGroupAddress(t.db,f.organizer,{...root,namespace:'club',slug:'workspace'});
 await saveBrief(t.db,f.organizer,{...root,body:'Investment club.',timezone:'UTC',expectedVersion:0});
 await t.db.query('update emba_team_state set timezone=$1',[noon()]);
 return {...f,root};
}
type F=Awaited<ReturnType<typeof fixture>>;
const inHours=(hours:number)=>new Date(Date.now()+hours*3600000).toISOString().slice(0,19)+'Z';
type Sent=Parameters<Carrier['email']>[0];
function carrier(){
 const sent:Sent[]=[],address=(personId:string)=>`${personId.slice(-3)}@example.test`;
 const it:Carrier={address:async personId=>address(personId),email:async message=>{sent.push(message);return {ok:true,providerId:'p'};}};
 return {it,sent,to:(p:Principal)=>sent.filter(message=>message.to===address(p.personId))};
}
async function vote(f:F,question:string,hours:number,voters?:Principal[]){
 const asked=await createAsk(t.db,f.organizer,{...f.root,question,kind:'one',options:['Yes','No'],closesAt:inHours(hours),reveal:'counts',job:'vote',chase:true,...(voters?{voters:voters.map(p=>p.personId)}:{})});
 if(!asked.saved)throw new Error(`not asked: ${asked.reason}`);
 return asked.ask;
}
const rows=async(where='true')=>(await t.db.query<{personId:string;kind:string;state:string}>(`select person_id as "personId",kind,state from emba_reach_message where ${where} order by created_at,person_id`)).rows;
/** Moves an ask back in time, keeping its length. The table's guard forbids it, so the guard is off for this one statement. */
const age=(question:string,interval:string)=>t.db.tx(async q=>{await q.query("set local session_replication_role='replica'");await q.query('update emba_ask set created_at=created_at-$2::interval,closes_at=closes_at-$2::interval where question=$1',[question,interval]);});
/** Moves what was sent back by `days`, as if it went out then. */
const earlier=async(days:number)=>{
 await t.db.query("update emba_reach_message set sent_at=sent_at-$1::interval",[`${days} days`]);
 await t.db.query("update emba_team_ask_chase set day=day-$1::int",[days]);
};

it('puts a vote to the chosen members only: they alone are sent it, counted and may answer',async()=>{
 const f=await fixture(),c=carrier();on();
 const chosen=[f.memberA,f.memberB,f.members[2]];
 const ask=await vote(f,'Approve the Q1 budget?',72,chosen);
 expect(ask).toMatchObject({chase:true,chosen:true,answered:0,expected:3});
 await drainReach(t.db,c.it);
 expect((await rows("kind='ask_new'")).map(row=>row.personId).sort()).toEqual(chosen.map(p=>p.personId).sort());
 expect(await answerAsk(t.db,f.members[3],{...f.root,number:ask.number,choices:['Yes']})).toMatchObject({saved:false,reason:'not_chosen'});
 expect(await answerAsk(t.db,f.memberA,{...f.root,number:ask.number,choices:['Yes']})).toMatchObject({saved:true});
 // A name that is not a current member is left out; none at all is refused.
 expect(await createAsk(t.db,f.organizer,{...f.root,question:'Nobody?',kind:'one',options:['Yes','No'],closesAt:inHours(72),chase:true,voters:[f.nonmember.personId]})).toEqual({saved:false,reason:'voters'});
},120000);

it('chases whoever has not voted at the open, halfway and 24 hours before, with counts and no names',async()=>{
 const f=await fixture(),c=carrier();on();
 const chosen=[f.memberA,f.memberB,f.members[2]];
 await vote(f,'Approve the Q1 budget?',72,chosen);
 expect(await drainReach(t.db,c.it)).toMatchObject({sent:3});
 await answerAsk(t.db,f.memberA,{...f.root,number:1,choices:['Yes']});
 // Halfway.
 await earlier(1);await age('Approve the Q1 budget?','36 hours');
 await drainReach(t.db,c.it);
 expect((await rows("kind='ask_chase' and state='sent'")).map(row=>row.personId).sort()).toEqual([f.memberB.personId,f.members[2].personId].sort());
 expect((await t.db.query("select count(*)::int as n from emba_ask_event where type='ask.reminded'")).rows[0].n).toBe(2);
 const [halfway]=c.to(f.memberB).filter(message=>message.subject.startsWith('Reminder'));
 expect(halfway.text).toContain('2 of 3 still to vote by');
 expect(halfway.text).toContain('yours is not in yet');
 expect(halfway.text).not.toMatch(/Member [A-Z0-9]/);
 // 24 hours before it closes, on another day.
 await earlier(1);await age('Approve the Q1 budget?','13 hours');
 await drainReach(t.db,c.it);
 expect((await rows("kind='ask_reminder' and state='sent'")).map(row=>row.personId).sort()).toEqual([f.memberB.personId,f.members[2].personId].sort());
 // Three in all: nothing more, however often the run comes round.
 await earlier(1);await drainReach(t.db,c.it);
 expect(c.to(f.memberB)).toHaveLength(3);
 expect(c.to(f.memberA)).toHaveLength(1);
},180000);

it('sends one message a day at most when two points fall on the same day',async()=>{
 const f=await fixture(),c=carrier();on();
 await vote(f,'Short vote?',10,[f.memberA,f.memberB]);
 await drainReach(t.db,c.it);
 // Halfway, and already within 24 hours of closing, on the day it opened.
 await t.db.query("update emba_reach_message set sent_at=sent_at-interval '4 hours'");
 await age('Short vote?','6 hours');
 await drainReach(t.db,c.it);
 expect((await rows("kind in ('ask_chase','ask_reminder')")).map(row=>row.state)).toEqual(['skipped','skipped','skipped','skipped']);
 expect(c.to(f.memberA)).toHaveLength(1);
},120000);

it('stops chasing with one press, and starts again',async()=>{
 const f=await fixture(),c=carrier();on();
 await vote(f,'Stop me?',72,[f.memberA]);
 await drainReach(t.db,c.it);
 expect(await setAskChase(t.db,f.memberB,{...f.root,number:1,chase:false})).toEqual({saved:false,reason:'not_yours'});
 expect(await setAskChase(t.db,f.organizer,{...f.root,number:1,chase:false})).toMatchObject({saved:true,changed:true,ask:{chase:false}});
 await earlier(1);await age('Stop me?','49 hours');
 await drainReach(t.db,c.it);
 expect(c.to(f.memberA)).toHaveLength(1);
 expect((await rows("kind<>'ask_new'")).every(row=>row.state==='skipped')).toBe(true);
 expect(await setAskChase(t.db,f.organizer,{...f.root,number:1,chase:true})).toMatchObject({saved:true,changed:true,ask:{chase:true}});
},120000);

it('is met once everyone chosen has voted, and stays open for changes',async()=>{
 const f=await fixture();
 await vote(f,'All in?',72,[f.memberA,f.memberB]);
 const met=async()=>(await t.db.query("select count(*)::int as n from emba_ask_event where type='ask.met'")).rows[0].n;
 await answerAsk(t.db,f.memberA,{...f.root,number:1,choices:['Yes']});
 expect(await met()).toBe(0);
 await answerAsk(t.db,f.memberB,{...f.root,number:1,choices:['No']});
 expect(await met()).toBe(1);
 expect(await answerAsk(t.db,f.memberB,{...f.root,number:1,choices:['Yes']})).toMatchObject({saved:true,changed:true});
 expect(await met()).toBe(1);
 expect((await askResults(t.db,f.organizer,{...f.root,number:1})).ask).toMatchObject({open:true,answered:2,expected:2});
},120000);
