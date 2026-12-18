import 'server-only';
import type { Db } from '../db';
import { groupPictureImage } from '../emba/group-picture';
import type { Brand } from '@/components/kit/card';
import { allCaptions, fileStem, lineOf, type Post, type SizeKey } from './kit';
import { cardPng } from './picture';
import type { BrandKit, Kit } from './store';
import { zip } from './zip';

// The files a kit hands over (openspec tool-nat, "The whole kit at once"): each card as a PNG at each of its sizes,
// a text file per caption, and copy.txt with every caption in posting order, as LaunchBrief's "ready" folder.

/** The brand as a PNG draws it: the group's picture read from the database, as a data address. */
export async function brandForFile(db: Db, kit: BrandKit): Promise<Brand> {
  const image = kit.picture ? await groupPictureImage(db, kit.picture).catch(() => null) : null;
  return { name: kit.name, sub: kit.sub, accent: kit.accent, deep: kit.deep, dark: kit.dark, amber: kit.amber, paper: kit.paper, ink: kit.ink, logo: image ? `data:image/png;base64,${Buffer.from(image).toString('base64')}` : null };
}
const linesAt = (post: Post, size: SizeKey) => Object.fromEntries(Object.keys({ ...post.lines, ...post.bySize[size] }).map(key => [key, lineOf(post, key, size)]));
export const postPng = (post: Post, size: SizeKey, brand: Brand) => cardPng({ layout: post.layout, lines: linesAt(post, size), size, brand });

/** The whole kit as one zip: a folder a post, numbered in posting order. */
export async function kitZip(db: Db, kit: Kit): Promise<Buffer> {
  const brand = await brandForFile(db, kit.brand), files: { name: string; data: Uint8Array }[] = [{ name: 'copy.txt', data: Buffer.from(allCaptions(kit.posts), 'utf8') }];
  for (const [index, post] of kit.posts.entries()) {
    const stem = fileStem(post.title), folder = `${String(index + 1).padStart(2, '0')}-${stem}`;
    for (const size of post.sizes) files.push({ name: `${folder}/${stem}-${size}.png`, data: await postPng(post, size, brand) });
    for (const channel of post.channels) files.push({ name: `${folder}/caption-${channel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`, data: Buffer.from(post.captions[channel] ?? '', 'utf8') });
  }
  return zip(files);
}
