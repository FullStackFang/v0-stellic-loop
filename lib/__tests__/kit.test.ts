// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { allCaptions, copyChecks, kitState, lineOf, refusedReady, type Post } from '../kit/kit';
import { hourBefore, recipe, type Facts } from '../kit/recipes';
import { ImportError, importCampaign } from '../kit/launchbrief';

// openspec tool-nat: recipes and post dates, facts and "needs", the Ready rules, copy checks, and a LaunchBrief campaign brought in.

const facts: Facts = { group: 'Consulting Club', title: 'Is consulting your next chapter?', day: '2026-11-19', time: '7:00 PM', zone: 'ET', place: null, link: 'https://example.org/e/abc', speaker: 'A Speaker', feedback: null };
const by = (posts: ReturnType<typeof recipe>, key: string) => posts.find(post => post.key === key)!;

describe('recipes', () => {
  it('dates a speaker event back from its day, with the hours of the day itself', () => {
    const posts = recipe('speaker', facts);
    expect(by(posts, 'd7').postDay).toBe('2026-11-12');
    expect(by(posts, 'd3').postDay).toBe('2026-11-16');
    expect([by(posts, 'tonight').postDay, by(posts, 'tonight').postTime]).toEqual(['2026-11-19', '9:00 AM']);
    expect(by(posts, 'hour').postTime).toBe('6:00 PM');
    expect(by(posts, 'live').postTime).toBe('7:00 PM');
    expect(posts.filter(post => post.optional).map(post => post.key).sort()).toEqual(['hour', 'soldout', 'thanks']);
  });
  it('lists posts in posting order, with cards for the room last and undated', () => {
    const posts = recipe('speaker', facts), dated = posts.filter(post => post.postDay);
    expect(dated.map(post => post.postDay)).toEqual([...dated.map(post => post.postDay)].sort());
    expect(posts.slice(-2).map(post => [post.key, post.state, post.postDay, post.channels])).toEqual([['holding', 'asset', null, []], ['feedback', 'asset', null, []]]);
    expect(posts.findIndex(post => post.key === 'tonight')).toBeLessThan(posts.findIndex(post => post.key === 'live'));
  });
  it('gives something without a date statement posts and no countdown', () => {
    const posts = recipe('nodate', { ...facts, day: null, time: null });
    expect(posts.map(post => post.layout)).toEqual(['statement', 'statement', 'statement']);
    expect(posts.every(post => post.postDay === null && post.state === 'draft')).toBe(true);
  });
  it('fills facts from the event and names the one it lacks', () => {
    const announce = by(recipe('speaker', facts), 'announce');
    expect(announce.lines.when).toBe('Thursday, November 19 · 7:00 PM ET');
    expect(announce.captions.LinkedIn).toContain('https://example.org/e/abc');
    expect(announce.sizes).toHaveLength(4);
    const bare = recipe('speaker', { ...facts, link: null });
    expect(by(bare, 'announce').needs).toEqual(['the event link']);
    expect(by(bare, 'announce').captions.WhatsApp).toContain('Needs the event link');
    expect(by(bare, 'holding').needs).toEqual([]);
    expect(by(bare, 'feedback').needs).toEqual(['a link for the QR code']);
  });
  it('counts an hour back across noon and midnight', () => {
    expect([hourBefore('12:30 PM'), hourBefore('12:00 AM'), hourBefore('1:15 PM')]).toEqual(['11:30 AM', '11:00 PM', '12:15 PM']);
  });
});

const post = (over: Partial<Post> = {}): Post => ({ id: 'p', position: 0, title: 'Announcement', postDay: '2026-11-05', postTime: null, layout: 'event', lines: { title: 'ONE' }, bySize: {}, sizes: ['1080x1080'],
  channels: ['LinkedIn', 'WhatsApp'], captions: { LinkedIn: 'a', WhatsApp: 'b' }, state: 'draft', needs: [], ...over });

describe('the Ready rules', () => {
  it('refuses Ready for a missing fact, a missing caption, a line off the card, and a card for the room', () => {
    expect(refusedReady(post())).toBeNull();
    expect(refusedReady(post({ needs: ['the event link'] }))).toBe('Needs the event link.');
    expect(refusedReady(post({ captions: { LinkedIn: 'a', WhatsApp: ' ' } }))).toBe('The WhatsApp caption is empty.');
    expect(refusedReady(post(), false)).toMatch(/runs off the card/);
    expect(refusedReady(post({ state: 'asset' }))).toMatch(/not posted/);
  });
  it('calls a kit Ready when every post is Ready or Posted, leaving out cards for the room', () => {
    expect(kitState([post(), post({ state: 'ready' })])).toEqual({ state: 'draft', ready: 1, toPost: 2 });
    expect(kitState([post({ state: 'ready' }), post({ state: 'posted' }), post({ state: 'asset' })]).state).toBe('ready');
    expect(kitState([post({ state: 'posted' })]).state).toBe('posted');
  });
  it('words a line differently for one size', () => {
    const one = post({ bySize: { '1200x630': { title: 'ONE LINE' } } });
    expect([lineOf(one, 'title', '1200x630'), lineOf(one, 'title', '1080x1080')]).toEqual(['ONE LINE', 'ONE']);
  });
  it('copies every caption in posting order, without cards for the room', () => {
    const all = allCaptions([post({ position: 2, title: 'Second' }), post({ position: 1, title: 'First' }), post({ position: 3, title: 'Slide', state: 'asset' })]);
    expect(all.indexOf('First')).toBeLessThan(all.indexOf('Second'));
    expect(all).not.toContain('Slide');
    expect(all).toContain('Post on: 2026-11-05 | Draft');
  });
});

describe('copy checks', () => {
  it('names each rule a caption breaks and passes a plain one', () => {
    expect(copyChecks('Join us on Thursday.')).toEqual([]);
    expect(copyChecks('Join us \u2014 Thursday')).toEqual(['No dashes']);
    expect(copyChecks('Wow! Come!')).toEqual(['At most one exclamation mark']);
    expect(copyChecks('We are excited to host her!')).toEqual(['"excited" reads as hype']);
    expect(copyChecks('Party \u{1F389} time \u{1F389}')).toEqual(['At most one emoji']);
  });
});

describe('a LaunchBrief campaign brought in', () => {
  const campaign = { slug: 'example', title: 'Example campaign', cards: ['cards/example-event.json', 'cards/example-countdown.json'] };
  const event = { slug: 'example-event', sizes: ['1080x1080', '1200x630', '1920x1080'], formats: ['png', 'pdf'], eyebrow: 'Small', title: ['Headline,', 'two lines.'], lede: 'Under it.', note: 'Note', date: 'A date',
    titleBySize: { '1200x630': 'Headline, one line.' }, post: { title: 'Event announcement', postDate: '2027-01-15', channels: ['LinkedIn'], status: 'DRAFT', thumb: '1080x1080' }, captions: { LinkedIn: 'A caption.' } };
  const countdown = { slug: 'example-countdown', type: 'message', sizes: ['1080x1080'], eyebrow: 'Starting in', hero: '30', unit: 'minutes', post: { title: 'Holding slide', status: 'ASSET' } };
  const files = { 'cards/example-event.json': event, 'cards/example-countdown.json': countdown };

  it('becomes a Draft Event card post and an Asset Message card, with the same lines, sizes, channel and day', () => {
    const { title, posts } = importCampaign(campaign, files);
    expect(title).toBe('Example campaign');
    expect(posts.map(each => [each.layout, each.state, each.postDay, each.sizes.length, each.channels])).toEqual([['event', 'draft', '2027-01-15', 3, ['LinkedIn']], ['message', 'asset', null, 1, []]]);
    expect(posts[0].lines).toEqual({ eyebrow: 'Small', title: 'Headline,|two lines.', lede: 'Under it.', note: 'Note', when: 'A date' });
    expect(posts[0].bySize).toEqual({ '1200x630': { title: 'Headline, one line.' } });
    expect(posts[1].lines).toMatchObject({ eyebrow: 'Starting in', hero: '30', unit: 'minutes' });
  });
  it('refuses what LaunchBrief refuses: an unknown size, a listed channel with no caption, a missing card, a slug twice', () => {
    expect(() => importCampaign(campaign, { ...files, 'cards/example-event.json': { ...event, sizes: ['999x999'] } })).toThrow(ImportError);
    expect(() => importCampaign(campaign, { ...files, 'cards/example-event.json': { ...event, captions: {} } })).toThrow(/LinkedIn caption is missing/);
    expect(() => importCampaign(campaign, { 'cards/example-event.json': event })).toThrow(/example-countdown.json was not added/);
    expect(() => importCampaign({ ...campaign, cards: ['a.json', 'b.json'] }, { 'a.json': event, 'b.json': event })).toThrow(/Two cards/);
    expect(() => importCampaign(campaign, { ...files, 'cards/example-countdown.json': { ...countdown, variant: 'save-the-date', type: undefined, sizes: ['1920x1080'] } })).toThrow(/not a size/);
  });
});
