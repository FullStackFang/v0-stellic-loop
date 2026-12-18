// The Campaign kit (openspec tool-nat): Nat's LaunchBrief rebuilt inside Loopd. A kit is a list of posts; a post is
// one locked layout drawn at its sizes, a posting day, its channels, a caption per channel and a state. Nothing here
// reads the database or the clock, so the board (a client component) and the server share it.

/** The four sizes LaunchBrief draws, by its own names for them: pixels wide, pixels high, what the board calls it. */
export const SIZES = { '1080x1080': [1080, 1080, 'Square'], '1920x1080': [1920, 1080, 'Wide'], '2160x1080': [2160, 1080, 'Eventbrite'], '1200x630': [1200, 630, 'Link card'] } as const;
export type SizeKey = keyof typeof SIZES;
export const SIZE_KEYS = Object.keys(SIZES) as SizeKey[];
export const isSize = (value: string): value is SizeKey => value in SIZES;

/** The locked layouts (design D2). Event, Save the date and Message are what LaunchBrief's code draws; Series and Statement are redrawn from its posted kit. */
export const LAYOUTS = { event: 'Event card', savedate: 'Save the date', message: 'Message', series: 'Series', statement: 'Statement' } as const;
export type Layout = keyof typeof LAYOUTS;
/** Save the date is square only, as in LaunchBrief. */
export const sizesFor = (layout: Layout): readonly SizeKey[] => layout === 'savedate' ? ['1080x1080'] : SIZE_KEYS;

/** A card's lines by name. A `|` starts a new line and `*word*` takes the accent colour. */
export type Lines = Record<string, string>;
/** The lines each layout has, in the order the board lists them. `fact` lines are filled from the event by code. */
export const FIELDS: Record<Layout, readonly { key: string; label: string; fact?: true; long?: true }[]> = {
  event: [{ key: 'eyebrow', label: 'Small line' }, { key: 'title', label: 'Headline' }, { key: 'lede', label: 'Under it' }, { key: 'note', label: 'Note' }, { key: 'when', label: 'When', fact: true }],
  savedate: [{ key: 'eyebrow', label: 'Small line' }, { key: 'weekday', label: 'Weekday', fact: true }, { key: 'bigDate', label: 'Date', fact: true }, { key: 'title', label: 'Event' }, { key: 'detail', label: 'Detail', fact: true }, { key: 'seats', label: 'Seats' }],
  message: [{ key: 'eyebrow', label: 'Small line' }, { key: 'headline', label: 'Headline' }, { key: 'hero', label: 'Big number' }, { key: 'unit', label: 'Under the number' }, { key: 'sub', label: 'Line' },
    { key: 'body', label: 'Paragraph', long: true }, { key: 'question', label: 'Over the QR code' }, { key: 'qr', label: 'QR code link' }],
  series: [{ key: 'pill', label: 'Tag' }, { key: 'date', label: 'Date', fact: true }, { key: 'num', label: 'Big number' }, { key: 'big', label: 'Headline' }, { key: 'sub', label: 'Under it' }, { key: 'foot', label: 'Foot' }],
  statement: [{ key: 'eyebrow', label: 'Small line' }, { key: 'title', label: 'Headline' }, { key: 'body', label: 'Paired lines', long: true }, { key: 'foot', label: 'Foot' }],
};

export const STATES = { draft: 'Draft', ready: 'Ready', posted: 'Posted', asset: 'Asset' } as const;
export type State = keyof typeof STATES;
export const CHANNELS = ['LinkedIn', 'WhatsApp'] as const;

export type Post = {
  id: string; position: number; title: string;
  /** The day it goes out, 'YYYY-MM-DD', and the hour when the recipe names one ("9:00 AM"). Null for an Asset. */
  postDay: string | null; postTime: string | null;
  layout: Layout; lines: Lines;
  /** A line worded differently for one size, as LaunchBrief's titleBySize and contentBySize. */
  bySize: Partial<Record<SizeKey, Lines>>;
  sizes: SizeKey[]; channels: string[]; captions: Record<string, string>; state: State;
  /** Facts the event lacks ("the event link"). A post that needs one cannot be Ready. */
  needs: string[];
};

/** A line as one size shows it. */
export const lineOf = (post: Pick<Post, 'lines' | 'bySize'>, key: string, size: SizeKey): string => post.bySize[size]?.[key] ?? post.lines[key] ?? '';

/** The copy rules of LaunchBrief's brand canon, which every group starts with. `hype` words are the group's own avoid list. */
export const HYPE = ['excited', 'thrilled', 'amazing', 'unmissable', 'game-changing', 'incredible'];
/** The rules a caption or card line breaks, in words. They warn; a person decides. */
export function copyChecks(text: string, avoid: readonly string[] = HYPE): string[] {
  const broken: string[] = [];
  if (/[\u2014\u2013]/.test(text)) broken.push('No dashes');
  if ((text.match(/!/g) ?? []).length > 1) broken.push('At most one exclamation mark');
  if ((text.match(/\p{Extended_Pictographic}/gu) ?? []).length > 1) broken.push('At most one emoji');
  const word = avoid.find(each => new RegExp(`\\b${each.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text));
  if (word) broken.push(`"${word}" reads as hype`);
  return broken;
}

/** Why a post cannot be marked Ready, or null when it can (design D4, D5, D6). `fits` is the board's measure of the shown card. */
export function refusedReady(post: Pick<Post, 'state' | 'channels' | 'captions' | 'needs'>, fits = true): string | null {
  if (post.state === 'asset') return 'A card for the room is not posted.';
  if (post.needs.length) return `Needs ${post.needs.join(' and ')}.`;
  if (!fits) return 'A line runs off the card. Shorten it or break it.';
  const missing = post.channels.find(channel => !post.captions[channel]?.trim());
  return missing ? `The ${missing} caption is empty.` : null;
}

/** A kit is Ready when every post in it is Ready or Posted; cards for the room do not count. */
export function kitState(posts: readonly Pick<Post, 'state'>[]): { state: 'draft' | 'ready' | 'posted'; ready: number; toPost: number } {
  const toPost = posts.filter(post => post.state !== 'asset'), ready = toPost.filter(post => post.state !== 'draft').length;
  return { state: !toPost.length || ready < toPost.length ? 'draft' : toPost.every(post => post.state === 'posted') ? 'posted' : 'ready', ready, toPost: toPost.length };
}

/** Posts in posting order: dated ones by day, then cards for the room. */
export const postingOrder = <T extends Pick<Post, 'position'>>(posts: readonly T[]): T[] => [...posts].sort((a, b) => a.position - b.position);

/** Every caption in posting order, as LaunchBrief's copy.txt. */
export function allCaptions(posts: readonly Post[]): string {
  return postingOrder(posts).filter(post => post.state !== 'asset').map(post => [`${post.title}\nPost on: ${post.postDay ?? 'any day'}${post.postTime ? `, ${post.postTime}` : ''} | ${STATES[post.state]}`,
    ...post.channels.map(channel => `${channel}\n${post.captions[channel] ?? ''}`)].join('\n\n')).join('\n\n--------------------\n\n');
}

/** A file name from a post's title: "7 days" is "7-days". */
export const fileStem = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'post';
