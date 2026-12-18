import { z } from 'zod';
import { isSize, sizesFor, type Layout, type Lines, type SizeKey, type State } from './kit';
import type { Draft } from './recipes';

// Bringing in a LaunchBrief campaign (openspec tool-nat, "Bring in a LaunchBrief campaign"): its campaign file and
// card files become a kit, field for field. Event, Save the date and Message cards map; the rules are the ones its
// own validateConfig applies (a known size, a caption for every listed channel, no slug twice).

export class ImportError extends Error {}

const text = z.string().max(4000);
const lines = z.union([text, z.array(text).max(12)]);
const card = z.looseObject({
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,80}$/),
  type: z.enum(['event', 'message']).optional(), variant: z.literal('save-the-date').optional(),
  sizes: z.array(z.string()).min(1).max(4).optional(),
  titleBySize: z.record(z.string(), lines).optional(), contentBySize: z.record(z.string(), z.record(z.string(), lines)).optional(),
  post: z.looseObject({ title: text.optional(), postDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), channels: z.array(z.string().max(40)).max(8).optional(), status: z.enum(['DRAFT', 'READY', 'POSTED', 'ASSET']).optional() }).optional(),
  captions: z.record(z.string(), text).optional(),
});
const campaign = z.looseObject({ slug: z.string().max(80), title: z.string().max(200).optional(), cards: z.array(z.string().max(200)).min(1).max(60) });

/** A card's line as the board writes it: LaunchBrief's array of lines becomes one line with `|` between them. */
const joined = (value: unknown) => Array.isArray(value) ? value.join('|') : typeof value === 'string' ? value : value === true ? '1' : '';
const KEYS: Record<Layout, Record<string, string>> = {
  event: { eyebrow: 'eyebrow', title: 'title', lede: 'lede', note: 'note', date: 'when' },
  savedate: { eyebrow: 'eyebrow', weekday: 'weekday', bigDate: 'bigDate', title: 'title', detail: 'detail', seats: 'seats' },
  message: { eyebrow: 'eyebrow', headline: 'headline', hero: 'hero', unit: 'unit', sub: 'sub', body: 'body', rule: 'rule', question: 'question', qr: 'qr', lockup: 'lockup' },
  series: {}, statement: {},
};

/** One card file as a post. Throws ImportError with words the page shows. */
export function cardToPost(raw: unknown): Draft & { bySize: Partial<Record<SizeKey, Lines>> } {
  const parsed = card.safeParse(raw);
  if (!parsed.success) throw new ImportError('That is not a LaunchBrief card file.');
  const data = parsed.data as z.infer<typeof card> & Record<string, unknown>;
  const layout: Layout = data.type === 'message' ? 'message' : data.variant === 'save-the-date' ? 'savedate' : 'event';
  const sizes = data.sizes ?? ['1080x1080'], bad = sizes.find(size => !isSize(size) || !sizesFor(layout).includes(size));
  if (bad) throw new ImportError(`${data.slug}: ${bad} is not a size ${layout === 'savedate' ? 'Save the date' : 'a card'} is drawn at.`);
  const state = (data.post?.status ?? 'DRAFT').toLowerCase() as State, channels = state === 'asset' ? [] : data.post?.channels ?? [], captions = data.captions ?? {};
  const missing = channels.find(channel => !captions[channel]?.trim());
  if (missing) throw new ImportError(`${data.slug}: the ${missing} caption is missing.`);
  const picked: Lines = {};
  for (const [theirs, ours] of Object.entries(KEYS[layout])) if (data[theirs] !== undefined) picked[ours] = joined(data[theirs]);
  const bySize: Partial<Record<SizeKey, Lines>> = {};
  for (const [size, title] of Object.entries(data.titleBySize ?? {})) if (isSize(size)) bySize[size] = { ...bySize[size], title: joined(title) };
  for (const [size, content] of Object.entries(data.contentBySize ?? {})) if (isSize(size))
    for (const [theirs, value] of Object.entries(content)) { const ours = KEYS[layout][theirs]; if (ours) bySize[size] = { ...bySize[size], [ours]: joined(value) }; }
  return { key: data.slug, title: data.post?.title ?? data.slug, layout, postDay: state === 'asset' ? null : data.post?.postDate ?? null, postTime: null, optional: false,
    sizes: sizes as SizeKey[], channels, lines: picked, captions: state === 'asset' ? {} : captions, state, needs: [], bySize };
}

/** A campaign file with its card files, by the path the campaign names each with. */
export function importCampaign(rawCampaign: unknown, files: Record<string, unknown>): { title: string; posts: ReturnType<typeof cardToPost>[] } {
  const parsed = campaign.safeParse(rawCampaign);
  if (!parsed.success) throw new ImportError('That is not a LaunchBrief campaign file.');
  const name = (path: string) => path.split('/').pop()!;
  const byName = new Map(Object.entries(files).map(([path, value]) => [name(path), value]));
  const posts = parsed.data.cards.map(path => { const file = byName.get(name(path)); if (file === undefined) throw new ImportError(`The card file ${name(path)} was not added.`); return cardToPost(file); });
  const twice = posts.find((post, index) => posts.findIndex(each => each.key === post.key) !== index);
  if (twice) throw new ImportError(`Two cards are called ${twice.key}.`);
  return { title: parsed.data.title ?? parsed.data.slug, posts };
}
