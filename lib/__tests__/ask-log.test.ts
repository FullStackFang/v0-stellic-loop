// @vitest-environment node
import {afterAll,beforeAll,beforeEach,expect,it} from 'vitest';
import {openTestDb,type TestDb} from '@/test/db';
import {seedEmbaFixture} from '@/test/emba-fixture';
import {authenticate,type Principal} from '@/lib/emba/access';
import {grantLease} from '@/lib/emba/consent';
import {registerGroupAddress} from '@/lib/emba/groups';
import {answerAsk,closeAsk,createAsk,type AskWrite} from '@/lib/emba/team-asks';

// openspec/changes/organizer-hub: specs/event-log (asks write to the event log) and design D7.
let t:TestDb;
beforeAll(async()=>{t=await openTestDb();});afterAll(async()=>{await t?.close();});beforeEach(async()=>{await t.reset();});
const forever='2099-01-01T00:00:00Z';
const inDays=(days:number)=>new Date(Date.now()+days*86400000).toISOString().slice(0,19)+'Z';
async function fixture(){
 const f=await seedEmbaFixture(t.db);await t.db.query("update emba_role set role='owner' where person_id=$1",[f.organizer.personId]);
 const root={orgId:f.orgId,loopId:f.rootId};
 await registerGroupAddress(t.db,f.organizer,{...root,namespace:'club',slug:'workspace'});
 return {...f,root};
}
type F=Awaited<ReturnType<typeof fixture>>;
const asked=(result:AskWrite)=>{if(!result.saved)throw new Error(`not saved: ${JSON.stringify(result)}`);return result.ask;};
const headcount=async(f:F,minCount?:number)=>asked(await createAsk(t.db,f.organizer,{...f.root,question:'AI club build night',kind:'one',options:["I'm in",'Maybe',"Can't"],closesAt:inDays(3),...(minCount?{minCount}:{})}));
const answer=(f:F,who:Principal,number:number,choice:string,via?:'personal_link')=>answerAsk(t.db,who,{...f.root,number,choices:[choice]},via);
type Event={type:string;personId:string|null;source:string;choices:number[]|null};
const log=async()=>(await t.db.query<Event>('select type,person_id as "personId",source,choices from emba_ask_event order by id')).rows;

it('creating and answering on the site append one event each, with ids and choice numbers only', async()=>{
 const f=await fixture(),ask=await headcount(f);
 await answer(f,f.memberA,ask.number,"I'm in");
 expect(await log()).toEqual([
  {type:'ask.created',personId:f.organizer.personId,source:'site',choices:null},
  {type:'ask.answered',personId:f.memberA.personId,source:'site',choices:[1]},
 ]);
 const {rows:columns}=await t.db.query<{name:string}>("select column_name as name from information_schema.columns where table_name='emba_ask_event'");
 expect(columns.map(column=>column.name).sort()).toEqual(['ask_id','at','choices','id','loop_id','org_id','person_id','source','type']);
});

it('an answer from a personal link is logged as link, and a changed answer appends a second event', async()=>{
 const f=await fixture(),ask=await headcount(f);
 await answer(f,f.memberA,ask.number,"I'm in",'personal_link');
 await answer(f,f.memberA,ask.number,"Can't",'personal_link');
 // Saving the same answer again changes nothing and logs nothing.
 await answer(f,f.memberA,ask.number,"Can't",'personal_link');
 expect((await log()).slice(1)).toEqual([
  {type:'ask.answered',personId:f.memberA.personId,source:'link',choices:[1]},
  {type:'ask.answered',personId:f.memberA.personId,source:'link',choices:[3]},
 ]);
});

it('an answer through an assistant is logged as assistant', async()=>{
 const f=await fixture(),ask=await headcount(f);
 await grantLease(t.db,f.memberB,{...f.root,clientId:'claude',actions:['plan:read','group-memory:write'],expiresAt:forever});
 const through=(await authenticate(t.db,'test',async()=>({issuer:f.memberB.issuer,subject:f.memberB.subject,clientId:'claude',scopes:['plan:read','group-memory:write'],expiresAt:Date.parse(forever)})))!;
 await answer(f,through,ask.number,'Maybe');
 expect((await log()).at(-1)).toEqual({type:'ask.answered',personId:f.memberB.personId,source:'assistant',choices:[2]});
});

it('a fewest number is met once, by Loopd', async()=>{
 const f=await fixture(),ask=await headcount(f,2);
 await answer(f,f.memberA,ask.number,"I'm in");
 expect((await log()).some(event=>event.type==='ask.met')).toBe(false);
 await answer(f,f.memberB,ask.number,"I'm in");
 await answer(f,f.organizer,ask.number,"I'm in");
 expect((await log()).filter(event=>event.type==='ask.met')).toEqual([{type:'ask.met',personId:null,source:'loopd',choices:null}]);
});

it('closing early is ask.closed by the person; passing the closing time is ask.lapsed by Loopd', async()=>{
 const f=await fixture(),early=await headcount(f);
 asked(await closeAsk(t.db,f.organizer,{...f.root,number:early.number}) as AskWrite);
 expect((await log()).at(-1)).toEqual({type:'ask.closed',personId:f.organizer.personId,source:'site',choices:null});
 const late=asked(await createAsk(t.db,f.organizer,{...f.root,question:'Dinner after?',kind:'one',options:['Yes','No'],closesAt:inDays(2)}));
 // As if time had gone by: the guard on the table is set aside for this only, as emba-club-asks.test.ts does.
 await t.db.query('alter table emba_ask disable trigger emba_ask_guard');
 await t.db.query("update emba_ask set created_at=clock_timestamp()-interval '2 hours',closes_at=clock_timestamp()-interval '1 hour' where number=$1",[late.number]);
 await t.db.query('alter table emba_ask enable trigger emba_ask_guard');
 // Any write to the team sweeps asks past their time first.
 await closeAsk(t.db,f.organizer,{...f.root,number:late.number});
 expect((await log()).at(-1)).toEqual({type:'ask.lapsed',personId:null,source:'loopd',choices:null});
});

it('a reminder is logged when it goes out, by the way it went', async()=>{
 const f=await fixture(),ask=await headcount(f);
 const {rows:[message]}=await t.db.query<{id:string}>("insert into emba_reach_message(org_id,loop_id,person_id,kind,ask_id) values($1,$2,$3,'ask_reminder',(select id from emba_ask where number=$4 and org_id=$1 and loop_id=$2)) returning id",[f.orgId,f.rootId,f.memberA.personId,ask.number]);
 expect((await log()).some(event=>event.type==='ask.reminded')).toBe(false);
 await t.db.query("update emba_reach_message set state='sent',way='whatsapp',sent_at=clock_timestamp() where id=$1",[message.id]);
 expect((await log()).at(-1)).toEqual({type:'ask.reminded',personId:f.memberA.personId,source:'whatsapp',choices:null});
});

it('the log is never edited or deleted, except that a deleted account clears its id', async()=>{
 const f=await fixture(),ask=await headcount(f);
 await answer(f,f.memberA,ask.number,"I'm in");
 await expect(t.db.query("update emba_ask_event set source='link'")).rejects.toThrow(/not edited/);
 await expect(t.db.query('delete from emba_ask_event')).rejects.toThrow(/not edited/);
 await t.db.query('update emba_ask_event set person_id=null where person_id=$1',[f.memberA.personId]);
 expect((await log()).map(event=>event.personId)).toEqual([f.organizer.personId,null]);
});
