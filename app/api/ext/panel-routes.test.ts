// @vitest-environment node
import {afterAll,beforeAll,beforeEach,describe,expect,it,vi} from 'vitest';
import {makePerson,openTestDb,type TestDb} from '@/test/db';
import {connectExt} from '@/lib/campus/ext';
import {findCampus} from '@/lib/campus/listings';
import {GET as LOOK} from './event/route';
import {POST as GO} from './go/route';
import {POST as HIDE} from './hide/route';
import {POST as PLACE} from './place/route';
import {POST as RULE} from './rule-match/route';
import {GET as WEEK} from './week/route';

// Spec: openspec/changes/events-across-cornell/specs/extension-panel ("The extension sends only what it says it sends",
// "Rule matches are counted, never the rule", "Members-only events stay on the laptop"), go-with-people ("Go with is the
// same from every place it is offered") and event-reading ("Rooms read from logged-in CampusGroups pages").
vi.mock('server-only',()=>({}));
let t:TestDb;
beforeAll(async()=>{t=await openTestDb();});afterAll(async()=>{await t?.close();});
beforeEach(async()=>{await t.reset();await t.db.query('delete from campus_feed');});

const EXT='chrome-extension://abcdefghijklmnopabcdefghijklmnop',CG='https://cornell.campusgroups.com/rsvp?id=';
async function setUp(){
 const cornell=(await findCampus(t.db,'cornell'))!;
 const people=[];
 for(const name of ['Ana Lopez','Ben Ito']){const {id}=await makePerson(t.db,name);await t.db.query('insert into campus_person(person_id,campus_id) values($1,$2)',[id,cornell.id]);people.push(id);}
 const {rows:[feed]}=await t.db.query<{id:string}>("insert into campus_feed(campus_id,source,url,review) values($1,'CampusGroups','https://feeds.test/cg.ics',true) returning id",[cornell.id]);
 const starts=new Date(Date.now()+86400000).toISOString();
 const listing=async(n:number,title:string,shown:boolean,open:boolean|null)=>{
  const {rows:[row]}=await t.db.query<{id:string}>(`insert into campus_listing(campus_id,origin,feed_id,feed_item_id,title,starts_at,source_url,waiting,hidden_at) values($1,'feed',$2,$3,$4,$5,$6,$7,$8) returning id`,
   [cornell.id,feed.id,`e${n}`,title,starts,`${CG}${n}`,!shown,shown?null:starts]);
  if(open!==null)await t.db.query("insert into campus_listing_reading(listing_id,text_hash,open,open_conf,model) values($1,repeat('0',64),$2,0.95,'test')",[row.id,open]);
  return row.id;
 };
 // Places are not cleared between tests: made once.
 const {rows:[place]}=await t.db.query<{id:string}>("insert into campus_place(campus_id,name,other_names,lat,lon) values($1,'Bloomberg Center','{}',40.75,-73.95) on conflict do nothing returning id",[cornell.id])
  .then(async made=>made.rows.length?made:t.db.query<{id:string}>("select id from campus_place where campus_id=$1 and name='Bloomberg Center'",[cornell.id]));
 return {ana:people[0],ben:people[1],place:place.id,mixer:await listing(1,'Founders mixer',true,true),waitingOpen:await listing(2,'Robotics night',false,true),members:await listing(3,'Officers meeting',false,false),
  token:await connectExt(t.db,people[0]),benToken:await connectExt(t.db,people[1])};
}
const headers=(token:string|null,origin:string|null=EXT)=>({...origin?{origin}:{},...token?{authorization:`Bearer ${token}`}:{},'content-type':'application/json'});
const post=async(route:(request:Request)=>Promise<Response>,token:string|null,body:object,origin:string|null=EXT)=>{const res=await route(new Request('http://loop.test/api/ext/x',{method:'POST',headers:headers(token,origin),body:JSON.stringify(body)}));return {status:res.status,body:await res.json()};};
const week=async(token:string|null,origin:string|null=EXT)=>{const res=await WEEK(new Request('http://loop.test/api/ext/week',{headers:headers(token,origin)}));return {status:res.status,body:await res.json()};};

describe('GET /api/ext/week',()=>{
 it('answers the week for the token’s person, the signed-out line without one, and refuses a web page',async()=>{
  const {token,mixer,waitingOpen,members}=await setUp();
  const got=await week(token);
  expect(got).toMatchObject({status:200,body:{state:'week',schools:expect.arrayContaining([{slug:'cornell',name:'Cornell'}])}});
  const ids=got.body.events.map((each:{id:string})=>each.id);
  expect(ids).toContain(mixer);
  // Waiting and not-open events are not listed.
  expect(ids).not.toContain(waitingOpen);expect(ids).not.toContain(members);
  expect((await week(null)).body).toEqual({state:'out',connect:expect.stringMatching(/\/ext\/connect$/),say:null});
  expect((await week(token,'https://evil.test')).status).toBe(403);
 });
});

describe('POST /api/ext/go',()=>{
 it('Go with from the panel answers the new count and the person’s own number; Can’t takes it back',async()=>{
  const {token,benToken,mixer}=await setUp();
  expect(await post(GO,token,{listing:mixer,min:3})).toEqual({status:200,body:{state:'ok',would:1,mine:3,going:false}});
  expect((await post(GO,benToken,{listing:mixer})).body).toEqual({state:'ok',would:2,mine:2,going:false});
  expect((await post(GO,benToken,{listing:mixer,cant:true})).body).toMatchObject({would:1,mine:null});
 });
 it('from the card on the event’s page answers the card, with Go with on it, exactly as from the panel',async()=>{
  const {token,mixer}=await setUp();
  const look=await LOOK(new Request(`http://loop.test/api/ext/event?url=${encodeURIComponent(CG+1)}`,{headers:headers(token)}));
  expect(await look.json()).toMatchObject({state:'none',go:{listing:mixer,would:0,mine:null},listed:true});
  expect((await post(GO,token,{listing:mixer,min:2,url:CG+1})).body).toMatchObject({state:'none',go:{listing:mixer,would:1,mine:2}});
 });
 it('refuses without a connected token, and a listing that is not there',async()=>{
  const {token,mixer}=await setUp();
  expect((await post(GO,null,{listing:mixer})).status).toBe(401);
  expect((await post(GO,token,{listing:'nope'})).status).toBe(400);
 });
});

describe('POST /api/ext/place',()=>{
 it('takes a room for an event open to everyone, and nothing for a members-only one',async()=>{
  const {token,waitingOpen,members,place}=await setUp();
  expect((await post(PLACE,token,{url:CG+2,place:'Bloomberg Center 091'})).body).toEqual({state:'ok',result:'placed'});
  const {rows:[open]}=await t.db.query<{placeId:string;waiting:boolean}>('select place_id as "placeId",waiting from campus_listing where id=$1',[waitingOpen]);
  expect(open).toEqual({placeId:place,waiting:false});
  expect((await post(PLACE,token,{url:CG+3,place:'Bloomberg Center 091'})).body).toEqual({state:'ok',result:'kept'});
  const {rows:[closed]}=await t.db.query('select place_seen_text as seen,place_id as "placeId" from campus_listing where id=$1',[members]);
  expect(closed).toEqual({seen:null,placeId:null});
 });
 it('says the page’s event is listed only when it is open to everyone',async()=>{
  const {token}=await setUp();
  const look=async(url:string)=>(await LOOK(new Request(`http://loop.test/api/ext/event?url=${encodeURIComponent(url)}`,{headers:headers(token)}))).json();
  expect(await look(CG+2)).toMatchObject({listed:true,room:true});
  expect(await look(CG+3)).not.toHaveProperty('listed');
  expect(await look(CG+99)).not.toHaveProperty('listed');
 });
});

describe('POST /api/ext/hide and /api/ext/rule-match',()=>{
 it('Not for me keeps the event out of the person’s picks',async()=>{
  const {token,ana,mixer}=await setUp();
  expect((await post(HIDE,token,{listing:mixer})).body).toEqual({state:'ok'});
  expect((await t.db.query('select 1 from campus_pick_hidden where person_id=$1 and listing_id=$2',[ana,mixer])).rows).toHaveLength(1);
 });
 it('records one match per event and person, then whether it was pressed, and nothing about the rule',async()=>{
  const {token,ana,mixer}=await setUp();
  await post(RULE,token,{listing:mixer,rule:'Thursday AI mixers'});
  await post(RULE,token,{listing:mixer});
  expect((await t.db.query('select tapped_at from campus_rule_match where person_id=$1',[ana])).rows).toEqual([{tapped_at:null}]);
  await post(RULE,token,{listing:mixer,tapped:true});
  const {rows}=await t.db.query('select * from campus_rule_match where person_id=$1',[ana]);
  expect(rows).toHaveLength(1);expect(rows[0].tapped_at).not.toBeNull();
  expect(JSON.stringify(rows)).not.toContain('Thursday');
 });
});
