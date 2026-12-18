// @vitest-environment node
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { cardPng } from '../kit/picture';
import { recipe, type Facts } from '../kit/recipes';
import { SIZES, lineOf, sizesFor, type Layout, type SizeKey } from '../kit/kit';
import { DEFAULT_COLOURS, type Brand } from '@/components/kit/card';

// openspec tool-nat task 2.1: every locked layout through next/og at every size it is drawn at, before anything is built on it.

const facts: Facts = { group: 'Consulting Club', title: 'Is consulting your next chapter?', day: '2026-11-19', time: '7:00 PM', zone: 'ET', place: null, link: 'https://example.org/e/abc', speaker: 'A Speaker', feedback: null };
const dot = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5" fill="#800902"/></svg>');
const brand: Brand = { name: 'Consulting Club', sub: 'at Cornell', logo: dot, ...DEFAULT_COLOURS };
const posts = recipe('speaker', facts);
const sample = (layout: Layout) => posts.find(post => post.layout === layout && (layout !== 'message' || post.key === 'feedback'))!;

describe('the locked layouts as PNG files', () => {
  for (const layout of ['event', 'savedate', 'message', 'series', 'statement'] as Layout[]) it(`draws ${layout} at each of its sizes`, async () => {
    const post = sample(layout);
    for (const size of sizesFor(layout)) {
      const lines = Object.fromEntries(Object.keys(post.lines).map(key => [key, lineOf({ lines: post.lines, bySize: {} }, key, size)]));
      const png = await cardPng({ layout, lines, size, brand, scale: 1 }), meta = await sharp(png).metadata();
      expect([meta.format, meta.width, meta.height]).toEqual(['png', SIZES[size as SizeKey][0], SIZES[size as SizeKey][1]]);
      // Not one flat colour: the card drew.
      const { channels } = await sharp(png).stats();
      expect(channels[0].stdev).toBeGreaterThan(5);
    }
  });
  it('exports at twice the pixels by default', async () => {
    const post = sample('event'), meta = await sharp(await cardPng({ layout: 'event', lines: post.lines, size: '1200x630', brand })).metadata();
    expect([meta.width, meta.height]).toEqual([2400, 1260]);
  });
});
