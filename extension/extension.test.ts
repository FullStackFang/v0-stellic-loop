import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {beforeAll,describe,expect,it,vi} from 'vitest';

// Spec: openspec/changes/loopd-browser-extension/specs/browser-extension ("A card on event pages of four sites", "People
// you know are in", "I'm in from the card", "Not connected"). The extension's scripts are plain scripts that put what
// they make on globalThis, as Chrome loads them.
type Pages={isEventPage(href:string):boolean};
type Card={CSS:string;draw(answer:object,on:Record<string,(...args:unknown[])=>void>,state?:{said?:string;busy?:boolean}):HTMLElement};
let pages:Pages,card:Card;
beforeAll(async()=>{
 // Run as Chrome runs a content script: a plain script in the page's global scope.
 for(const file of ['pages.js','card.js'])(0,eval)(readFileSync(join(__dirname,file),'utf8'));
 ({LoopdPages:pages,LoopdCard:card}=globalThis as unknown as {LoopdPages:Pages;LoopdCard:Card});
});

describe('which pages get a card',()=>{
 it('single event pages of the four sites',()=>{
  for(const href of ['https://lu.ma/fall-founders-mixer','https://luma.com/fall-founders-mixer?tk=x','https://posh.vip/e/rooftop-closing-party','https://www.eventbrite.com/e/nyc-climate-tech-night-tickets-123',
   'https://cornelltech.campusgroups.com/rsvp?id=2132977','https://cornelltech.campusgroups.com/CTDEI/rsvp_boot?id=2132977','https://cornelltech.campusgroups.com/w/_/_/events/Y29ybmVsbHRlY2g6RXZlbnQ6MjEzMjk3Nw=='])
   expect(pages.isEventPage(href),href).toBe(true);
 });
 it('no other page of those sites, and no other site',()=>{
  for(const href of ['https://lu.ma/','https://luma.com/discover','https://lu.ma/u/ana','https://posh.vip/','https://posh.vip/explore','https://www.eventbrite.com/d/ny--new-york/events/',
   'https://cornelltech.campusgroups.com/ctdei/home/','https://cornelltech.campusgroups.com/rsvp','http://lu.ma/x','https://example.com/e/x','https://lu.ma.example.com/x','not a link'])
   expect(pages.isEventPage(href),href).toBe(false);
 });
});

const kit={field:'oklch(82% 0.12 38)',ink:'oklch(24% 0.035 30)',action:'oklch(48.5% 0.185 27)'};
const face=(first:string,me=false)=>({first,photo:`https://loop.test/animals/${first}.webp`,...me?{me:true}:{}});
const on=()=>({in:vi.fn(),leave:vi.fn(),copy:vi.fn(),close:vi.fn()});
const buttons=(node:HTMLElement)=>[...node.querySelectorAll('button,a')].map(each=>each.textContent);

describe('the card',()=>{
 it('people you know are in: their faces and names, a count of the rest, I’m in and Invite',()=>{
  const act=on(),node=card.draw({state:'known',campus:'Cornell Tech',kit,known:[face('Dev'),face('Noor'),face('Bea')],others:8,invite:'https://loop.test/o/abc'},act);
  expect(node.textContent).toContain('3 people you know are in');
  expect(node.textContent).toContain('Dev, Noor, Bea');
  expect(node.textContent).toContain('8 more from Cornell Tech are going');
  expect([...node.querySelectorAll('img')].map(img=>img.getAttribute('alt'))).toEqual(['Dev','Noor','Bea']);
  expect(buttons(node)).toEqual(['Close','I’m in','Invite']);
  expect(node.querySelector('a')!.getAttribute('href')).toBe('https://loop.test/o/abc');
  (node.querySelectorAll('button')[1] as HTMLButtonElement).click();expect(act.in).toHaveBeenCalled();
  expect(node.style.getPropertyValue('--field')).toBe(kit.field);
 });
 it('you are in: your face with theirs, the share link to copy, Invite and Leave, and no word of a ticket',()=>{
  const act=on(),node=card.draw({state:'in',campus:'Cornell Tech',kit,faces:[face('Ana',true),face('Dev'),face('Noor')],others:2,share:'https://loop.test/o/abc',invite:'https://loop.test/o/abc',leave:true},act);
  expect(node.textContent).toContain('You’re in, with Dev and Noor');
  expect(node.textContent).toContain('loop.test/o/abc');
  expect(buttons(node)).toEqual(['Close','Copy link','Invite','Leave']);
  expect(node.textContent).not.toMatch(/regist|ticket/i);
  (node.querySelectorAll('button')[1] as HTMLButtonElement).click();expect(act.copy).toHaveBeenCalledWith('https://loop.test/o/abc');
  // Checked in: no Leave.
  expect(buttons(card.draw({state:'in',campus:'Cornell Tech',kit,faces:[face('Ana',true)],others:0,share:'https://loop.test/o/abc',invite:'https://loop.test/o/abc',leave:false},on()))).toEqual(['Close','Copy link','Invite']);
 });
 it('nobody you know: no names or faces, and a new event says I’m in adds it',()=>{
  const node=card.draw({state:'none',campus:'Cornell Tech',kit,seen:false,others:0},on());
  expect(node.textContent).toContain('Nobody you know yet');
  expect(node.textContent).toContain('adds it to Cornell Tech’s list');
  expect(node.querySelectorAll('img')).toHaveLength(0);
  expect(buttons(node)).toEqual(['Close','I’m in']);
  expect(card.draw({state:'none',campus:'Cornell Tech',kit,seen:true,others:4},on()).textContent).not.toContain('adds it');
 });
 it('not connected: a count when there is one, and one button to sign in',()=>{
  const node=card.draw({state:'out',going:7,connect:'https://loop.test/ext/connect',say:null},on());
  expect(node.textContent).toContain('See who you know here');
  expect(node.textContent).toContain('7 students are going');
  expect(buttons(node)).toEqual(['Close','Sign in with school email']);
  expect(node.querySelector('a')!.getAttribute('href')).toBe('https://loop.test/ext/connect');
  expect(node.querySelectorAll('img')).toHaveLength(0);
  expect(card.draw({state:'out',going:null,connect:'https://loop.test/ext/connect',say:null},on()).textContent).not.toMatch(/going/);
 });
 it('finish in Loopd, and a refusal shown in Loopd’s words',()=>{
  const node=card.draw({state:'finish',finish:'https://loop.test/c/cornell-tech?post=x'},on());
  expect(buttons(node)).toEqual(['Close','Finish in Loopd']);
  const refused=card.draw({state:'none',campus:'Cornell Tech',kit,seen:false,others:0},on(),{said:'You have three plans coming up.'});
  expect(refused.querySelector('[role=alert]')!.textContent).toBe('You have three plans coming up.');
 });
 it('sets every text as text, never as markup',()=>{
  const node=card.draw({state:'known',campus:'<b>x</b>',kit,known:[face('<img src=x onerror=alert(1)>')],others:1,invite:null},on());
  expect(node.querySelectorAll('img')).toHaveLength(1);
  expect(node.querySelector('b')!.textContent).toBe('<img src=x onerror=alert(1)>');
 });
});

// Spec: openspec/changes/events-across-cornell (design D5, D8, D11, D12, D13): standing rules on the laptop, free/busy,
// the CampusGroups room, members-only events kept local, and Go with on the card.
type Rule={text:string;tags:string[];days:string[];from:string|null;to:string|null;min:number;free:boolean};
type Rules={parseRule(text:string,tags:string[]):Rule;lineOf(rule:Rule,asking?:boolean):{kind:string;text:string;miss?:boolean}[];readRule(text:string,tags:string[],lm?:unknown):Promise<{rule:Rule;by:string}>;matches(rule:Rule,event:object,busy:object[]|null):boolean;
 ruleMatches(rules:Rule[],events:object[],busy:object[]|null):{event:{id:string};min:number}[];topPicks(c:{id:string;why:string}[],events:object[],busy:object[]|null):{id:string}[];
 freeBusy(token:string,from:number,to:number,fetchFn:unknown):Promise<object[]|null>;icsFor(item:object,now?:Date):string|null};
type Reading={readCampusGroups(doc:Document):{title:string;room:string;address:string;photo:string;when:{starts:string;ends:string|null}|null};pageAction(answer:object|null,href:string):string};
let rules:Rules,reading:Reading;
beforeAll(()=>{
 (0,eval)(readFileSync(join(__dirname,'rules.js'),'utf8'));
 rules=(globalThis as unknown as {LoopdRules:Rules}).LoopdRules;reading=pages as unknown as Reading;
});
const TAGS=['talks','games','music','food'];
// Tuesday 8 December 2026, 6pm in Ithaca.
const talk={id:'a',startsAt:'2026-12-08T23:00:00Z',endsAt:'2026-12-09T00:30:00Z',tz:'America/New_York',tags:['talks'],mine:null};

describe('standing rules',()=>{
 it('writes a rule as its Loopd line, marking what the words did not say',()=>{
  const line=(text:string)=>rules.lineOf(rules.parseRule(text,TAGS),true).map(part=>part.miss?`[${part.text}]`:part.text).join(' · ');
  expect(line('Talks on Tuesdays if 3 go, when I’m free')).toBe('@talks · Tue · 3 go · free');
  expect(line('games on weekends evenings')).toMatch(/· weekends · evening · 2 go$/);
  expect(line('dinners after 7 if 4+')).toBe('[what?] · [which days?] · 7 pm on · 4 go');
  expect(rules.lineOf(rules.parseRule('dinners after 7 if 4+',TAGS)).map(part=>part.text).join(' · ')).toBe('anything · any day · 7 pm on · 4 go');
 });
 it('the plain reading, when Chrome has no built-in model, fills the pills',async()=>{
  const {rule,by}=await rules.readRule('Talks on Tuesdays if 3 go, when I’m free',TAGS,undefined);
  expect(by).toBe('form');
  expect(rule).toMatchObject({tags:['talks'],days:['Tuesday'],min:3,free:true,from:null});
  expect(rules.parseRule('games on weekends evenings',TAGS)).toMatchObject({tags:['games'],days:['Sunday','Saturday'].sort((a,b)=>['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].indexOf(a)-['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].indexOf(b)),from:'17:00',min:2,free:false});
 });
 it('the built-in model is held to the family’s tags; a tag not on the list is dropped',async()=>{
  const prompt=vi.fn(async()=>JSON.stringify({tags:['talks','karaoke'],days:['Tuesday'],from:'17:00',to:'22:00',min_people:4,only_if_free:false}));
  const lm={availability:async()=>'available',create:async()=>({prompt,destroy(){}})};
  const {rule,by}=await rules.readRule('talks tuesday nights if 4 go',TAGS,lm);
  expect(by).toBe('model');
  expect(rule).toMatchObject({tags:['talks'],days:['Tuesday'],from:'17:00',to:'22:00',min:4,free:false});
  expect((prompt.mock.calls[0] as unknown[])[1]).toMatchObject({responseConstraint:{properties:{tags:{items:{enum:TAGS}}}}});
 });
 it('a model that fails falls back to the plain reading',async()=>{
  const lm={availability:async()=>'available',create:async()=>({prompt:async()=>'not json',destroy(){}})};
  expect((await rules.readRule('music if 5 go',TAGS,lm))).toMatchObject({by:'form',rule:{tags:['music'],min:5}});
 });
 it('matches on tag, day and hours; an event already pressed does not match again',()=>{
  const rule=rules.parseRule('talks on tuesdays after 5pm if 3 go',TAGS);
  expect(rules.matches(rule,talk,null)).toBe(true);
  expect(rules.matches(rule,{...talk,tags:['games']},null)).toBe(false);
  expect(rules.matches(rule,{...talk,startsAt:'2026-12-09T23:00:00Z'},null)).toBe(false);
  expect(rules.matches(rule,{...talk,startsAt:'2026-12-08T15:00:00Z'},null)).toBe(false);
  expect(rules.ruleMatches([rule],[talk,{...talk,id:'b',mine:3}],null)).toEqual([{event:talk,min:3}]);
 });
});

describe('free/busy',()=>{
 const busy=[{start:'2026-12-08T22:30:00Z',end:'2026-12-08T23:30:00Z'}];
 it('a “when I’m free” rule matches only with a calendar that says free',()=>{
  const rule=rules.parseRule('talks when I’m free',TAGS);
  expect(rules.matches(rule,talk,null)).toBe(false);
  expect(rules.matches(rule,talk,busy)).toBe(false);
  expect(rules.matches(rule,talk,[])).toBe(true);
 });
 it('busy picks drop out, and three are shown at most',()=>{
  const events=['a','b','c','d','e'].map((id,n)=>({...talk,id,startsAt:n?`2026-12-1${n}T23:00:00Z`:talk.startsAt}));
  const shown=rules.topPicks(events.map(event=>({id:event.id,why:'x'})),events,busy);
  expect(shown.map(pick=>pick.id)).toEqual(['b','c','d']);
 });
 it('asks Google only, without cookies, and gives null when it fails',async()=>{
  const fetchFn=vi.fn(async()=>new Response(JSON.stringify({calendars:{primary:{busy}}})));
  expect(await rules.freeBusy('tok',0,86400000,fetchFn)).toEqual(busy);
  const [url,init]=fetchFn.mock.calls[0] as unknown as [string,RequestInit];
  expect(url).toBe('https://www.googleapis.com/calendar/v3/freeBusy');
  expect(init).toMatchObject({credentials:'omit',headers:{authorization:'Bearer tok'}});
  expect(await rules.freeBusy('tok',0,1,async()=>new Response('',{status:401}))).toBeNull();
  expect(await rules.freeBusy('tok',0,1,async()=>{throw new Error('offline');})).toBeNull();
 });
});

const doc=(html:string)=>new DOMParser().parseFromString(html,'text/html');
describe('a CampusGroups page',()=>{
 it('the room, title and time a signed-in student sees',()=>{
  const seen=reading.readCampusGroups(doc('<h1>Resume Drop-in</h1><div itemprop="location"><span itemprop="name">Gates Hall G01</span><span itemprop="address">Ithaca, NY</span></div><div class="rsvp__event-date">Tuesday, December 8, 2026 6:00 PM - 7:30 PM</div>'));
  expect(seen).toMatchObject({title:'Resume Drop-in',room:'Gates Hall G01',address:'Ithaca, NY'});
  expect(seen.when?.starts).toBe(new Date('December 8 2026 6:00 PM').toISOString());
  expect(seen.when?.ends).toBe(new Date('December 8 2026 7:30 PM').toISOString());
 });
 it('a label before the value works; a public page’s “Sign in to” is no room',()=>{
  expect(reading.readCampusGroups(doc('<h1>X</h1><dl><dt>Location</dt><dd>Statler Hall 196</dd></dl>')).room).toBe('Statler Hall 196');
  expect(reading.readCampusGroups(doc('<h1>X</h1><div class="event-location">Sign in to see the location</div>')).room).toBe('');
 });
 it('the room goes only for an event listed as open; an unlisted one is kept on the laptop; nothing elsewhere',()=>{
  const cg='https://cornell.campusgroups.com/rsvp?id=7';
  expect(reading.pageAction({state:'none',listed:true,room:'x'},cg)).toBe('room');
  expect(reading.pageAction({state:'none',listed:true},cg)).toBe('none');
  expect(reading.pageAction({state:'new'},cg)).toBe('keep');
  expect(reading.pageAction({state:'out'},cg)).toBe('none');
  expect(reading.pageAction({state:'refused'},cg)).toBe('none');
  expect(reading.pageAction({state:'new'},'https://lu.ma/x')).toBe('none');
 });
 it('the banner is read only when campusgroups.com serves it, and goes while the open event has no picture',()=>{
  const page=(html:string)=>{const d=doc(html);const base=d.createElement('base');base.href='https://cornell.campusgroups.com/rsvp?id=7';d.head.append(base);return d;};
  expect(reading.readCampusGroups(page('<h1>X</h1><div class="event-image"><img src="/upload/cornell/banner.jpg"></div>')).photo).toBe('https://cornell.campusgroups.com/upload/cornell/banner.jpg');
  expect(reading.readCampusGroups(page('<h1>X</h1><div class="event-image"><img src="https://tracker.test/p.gif"></div>')).photo).toBe('');
  expect(reading.pageAction({state:'none',listed:true,photo:true},'https://cornell.campusgroups.com/rsvp?id=7')).toBe('room');
 });
 it('a kept event can go to the calendar as a file made here',()=>{
  const ics=rules.icsFor({url:'https://cornell.campusgroups.com/rsvp?id=9',title:'Board, dinner; members',starts:'2026-12-08T23:00:00.000Z',ends:null,room:'Willard Straight'},new Date('2026-12-04T12:00:00Z'))!;
  expect(ics).toContain('DTSTART:20261208T230000Z');
  expect(ics).toContain('DTEND:20261209T010000Z');
  expect(ics).toContain('SUMMARY:Board\\, dinner\\; members');
  expect(ics).toContain('LOCATION:Willard Straight');
  expect(rules.icsFor({title:'No time'})).toBeNull();
 });
});

describe('Go with on the card',()=>{
 const go={listing:'00000000-0000-4000-8000-000000000001',would:2,mine:null};
 it('a feed event shows Go with in place of I’m in, then the stepper',()=>{
  const act={...on(),stepper:vi.fn(),step:vi.fn(),go:vi.fn(),cant:vi.fn()};
  const first=card.draw({state:'none',campus:'Cornell',kit,others:0,invite:null,seen:true,go},act);
  expect(buttons(first)).toContain('Go with');
  expect(buttons(first)).not.toContain('I’m in');
  const stepper=(card.draw as (a:object,o:object,s:object)=>HTMLElement)({state:'none',campus:'Cornell',kit,others:0,invite:null,go},act,{stepping:true,min:3});
  expect(stepper.textContent).toContain('I’d go if at least−3+');
  (stepper.querySelector('[aria-label="One more"]') as HTMLButtonElement).click();
  expect(act.step).toHaveBeenCalledWith(1);
  [...stepper.querySelectorAll('button')].find(each=>each.textContent==='Count me in')!.click();
  expect(act.go).toHaveBeenCalledWith(3);
 });
 it('once pressed: the person’s own number, the count, and Can’t',()=>{
  const act={...on(),cant:vi.fn()},node=card.draw({state:'none',campus:'Cornell',kit,others:0,invite:null,go:{...go,mine:4}},act);
  expect(node.textContent).toContain('You’d go if at least 4 go. 2 would go.');
  [...node.querySelectorAll('button')].find(each=>each.textContent==='Can’t')!.click();
  expect(act.cant).toHaveBeenCalled();
 });
});

// Spec: openspec/changes/im-in-if/specs/im-in-if ("Phase 2, three answers on the extension card"); design D2, D10;
// public/demo/mockups-im-in-if-card.html.
describe('I’m in, Maybe and Can’t on the card',()=>{
 const pact={off:null,last:null,picks:[],with:[]},go={listing:'00000000-0000-4000-8000-000000000001',would:3,mine:null};
 const draw=(a:object,o:object,s?:object)=>(card.draw as (a:object,o:object,s?:object)=>HTMLElement)(a,o,s);
 const acts=()=>({...on(),maybe:vi.fn(),cant:vi.fn(),bring:vi.fn(),skip:vi.fn(),pick:vi.fn(),unpick:vi.fn(),typed:vi.fn(),add:vi.fn(),back:vi.fn(),done:vi.fn(),change:vi.fn(),send:vi.fn(),again:vi.fn()});
 const click=(node:HTMLElement,text:string)=>[...node.querySelectorAll('button')].find(each=>each.textContent===text)!.click();
 const people=[{handle:'h1',first:'Sam',photo:'https://loop.test/a/15.webp',in:false},{handle:'h2',first:'Dev',photo:'https://loop.test/a/22.webp',in:true}];

 it('three buttons where I’m in and Go with were, and no stepper; drawing sends nothing',()=>{
  const act=acts(),node=draw({state:'known',campus:'Cornell',kit,known:[face('Priya'),face('Dev')],others:14,invite:null,go,pact},act);
  expect(node.textContent).toContain('Priya and Dev are in');
  expect(buttons(node)).toEqual(['Close','I’m in','Maybe','Can’t']);
  expect(buttons(node)).not.toContain('Go with');
  for(const fn of Object.values(act))expect(fn).not.toHaveBeenCalled();
  click(node,'Maybe');expect(act.maybe).toHaveBeenCalled();
  click(node,'Can’t');expect(act.cant).toHaveBeenCalled();
 });
 it('Maybe is off on a members-only page and on a page new to Loopd, with one line saying why',()=>{
  for(const off of ['Members-only events stay on your laptop, so nobody can be asked.','Press I’m in first to add this event to Loopd.']){
   const act=acts(),node=draw({state:'none',campus:'Cornell',kit,seen:false,others:0,pact:{...pact,off}},act);
   const maybe=[...node.querySelectorAll('button')].find(each=>each.textContent==='Maybe')!;
   expect(node.textContent).toContain(off);
   expect(maybe.disabled).toBe(true);
   maybe.click();expect(act.maybe).not.toHaveBeenCalled();
  }
 });
 it('one person at a time: Skip or “Sam too”; picks as pills that come off; Done carries the count',()=>{
  const act=acts(),node=draw({state:'none',campus:'Cornell',kit,seen:true,others:3,pact},act,{ui:{view:'deck',kind:'maybe',people,at:0,picks:[{handle:'h0',first:'Priya',photo:'https://loop.test/a/14.webp'}]}});
  expect(node.textContent).toContain('I’d go with…');
  expect(buttons(node)).toEqual(['Done · 1','Priya','···','Skip','Sam too']);
  click(node,'Sam too');expect(act.pick).toHaveBeenCalled();
  click(node,'Priya');expect(act.unpick).toHaveBeenCalledWith(0);
  click(node,'···');expect(act.typed).toHaveBeenCalled();
  const dev=draw({state:'none',campus:'Cornell',kit,seen:true,others:3,pact},act,{ui:{view:'deck',kind:'maybe',people,at:1,picks:[]}});
  expect(dev.textContent).toContain('In already · pick them and you’re in now');
  expect(buttons(dev)[0]).toBe('Cancel');
 });
 it('someone not on Loopd: a first name and an email, read only when Add is pressed',()=>{
  const act=acts(),node=draw({state:'none',campus:'Cornell',kit,seen:true,others:3,pact},act,{ui:{view:'typed',kind:'maybe',people,at:0,picks:[]}});
  const [name,email]=[...node.querySelectorAll('input')];
  name.value='Jordan';email.value='jordan@x.org';
  click(node,'Add');expect(act.add).toHaveBeenCalledWith('Jordan','jordan@x.org');
  expect(node.textContent).toContain('If they don’t answer, their address is deleted.');
 });
 it('Send names them, and says nobody sees it unless they say yes',()=>{
  const act=acts(),picks=[{handle:'h0',first:'Priya',photo:'x'},{handle:'h1',first:'Sam',photo:'y'},{name:'Jordan',email:'j@x.org',first:'Jordan',photo:null}];
  const node=draw({state:'none',campus:'Cornell',kit,seen:true,others:3,pact},act,{ui:{view:'send',kind:'maybe',people,at:2,picks}});
  expect(node.textContent).toContain('You’d go with Priya, Sam or Jordan');
  expect(node.textContent).toContain('Nobody sees you picked them unless they say yes.');
  click(node,'Send to all three');expect(act.send).toHaveBeenCalled();
 });
 it('back on the card: Maybe waiting, with a Go with number as a line; It’s on; Can’t',()=>{
  const waiting=draw({state:'known',campus:'Cornell',kit,known:[face('Priya')],others:2,invite:null,go:{...go,mine:4},pact:{...pact,last:'maybe',picks:[{first:'Priya',photo:'x',said:true},{first:'Sam',photo:'y',said:false}]}},acts());
  expect(waiting.textContent).toContain('Maybe · you’d go with Priya or Sam');
  expect(waiting.textContent).toContain('Priya said yes.');
  expect(waiting.textContent).toContain('You’d go if at least 4 go. 3 would go.');
  expect(buttons(waiting)).toEqual(['Close','Go anyway','Can’t']);
  const on_=draw({state:'in',campus:'Cornell',kit,faces:[face('Ana',true),face('Priya')],others:0,share:'https://loop.test/o/abc',invite:'https://loop.test/o/abc',leave:true,pact:{...pact,last:'maybe',with:['Priya']}},acts());
  expect(on_.textContent).toContain('It’s on with Priya');
  expect(buttons(on_)).toEqual(['Close','Copy link','Bring someone','Can’t']);
  const cant=draw({state:'known',campus:'Cornell',kit,known:[face('Priya')],others:0,invite:null,pact:{...pact,last:'cant'}},acts());
  expect(cant.textContent).toContain('You can’t make it');
  expect(buttons(cant)).toEqual(['Close','Changed my mind']);
 });
});

describe('what the worker sends for Maybe',()=>{
 type Listener=(message:object,sender:{id?:string;url?:string},reply:(value:unknown)=>void)=>boolean;
 let listener:Listener;
 const fetched:{url:string;body:unknown}[]=[],PAGE='https://lu.ma/fall-founders-mixer';
 beforeAll(()=>{
  const store:Record<string,unknown>={token:'T'.repeat(43),base:'http://localhost:3000'};
  (globalThis as unknown as {chrome:object}).chrome={
   runtime:{id:'ext',getManifest:()=>({}),onMessage:{addListener:(fn:Listener)=>{listener=fn;}}},
   storage:{local:{get:async()=>store,set:async(more:object)=>Object.assign(store,more),remove:async()=>{}}},
   sidePanel:{setPanelBehavior:()=>Promise.resolve()},action:{onClicked:{addListener:()=>{}}},
  };
  globalThis.fetch=vi.fn(async(url:string,init?:{body?:string})=>{fetched.push({url,body:init?.body?JSON.parse(init.body):undefined});return new Response('{"state":"ok"}');}) as never;
  (0,eval)(readFileSync(join(__dirname,'worker.js'),'utf8'));
 });
 const send=(message:object)=>new Promise(done=>{if(!listener({...message,url:PAGE},{id:'ext',url:PAGE},done))done(false);});

 it('the list, the picks only as handles or a typed name and email, and Can’t',async()=>{
  fetched.length=0;
  await send({kind:'if-list'});
  await send({kind:'if-list',only:'maybe'});
  await send({kind:'if-save',answer:'maybe',names:[{handle:'h1',first:'Sam',photo:'x'},{name:' Jordan ',email:'jordan@x.org',first:'Jordan'}]});
  await send({kind:'cant',names:[{handle:'h1'}]});
  expect(fetched.map(each=>each.url)).toEqual([`http://localhost:3000/api/ext/if?url=${encodeURIComponent(PAGE)}`,`http://localhost:3000/api/ext/if?url=${encodeURIComponent(PAGE)}&only=maybe`,'http://localhost:3000/api/ext/if','http://localhost:3000/api/ext/if']);
  expect(fetched[2].body).toEqual({url:PAGE,answer:'maybe',names:[{handle:'h1'},{name:'Jordan',email:'jordan@x.org'}]});
  expect(fetched[3].body).toEqual({url:PAGE,cant:true});
 });
 it('a fourth name, a bad address or an empty list is never sent',async()=>{
  fetched.length=0;
  expect(await send({kind:'if-save',names:[{handle:'a'},{handle:'b'},{handle:'c'},{handle:'d'}]})).toBe(false);
  expect(await send({kind:'if-save',names:[{name:'Jo',email:'not an address'}]})).toBe(false);
  expect(await send({kind:'if-save',names:[{name:'x'.repeat(81),email:'jo@x.org'}]})).toBe(false);
  expect(await send({kind:'if-save',names:[]})).toBe(false);
  expect(fetched).toEqual([]);
 });
});
