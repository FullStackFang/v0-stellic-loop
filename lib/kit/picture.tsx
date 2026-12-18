import 'server-only';
import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { KitCard, type Brand } from '@/components/kit/card';
import { SIZES, type Layout, type Lines, type SizeKey } from './kit';

// A card as a PNG file (openspec tool-nat, design D1): the board's own component, drawn by next/og at twice its
// pixels, as LaunchBrief exports at 2x. Roboto is the layouts' font, bundled in public/fonts (SIL Open Font License, see Roboto-LICENSE.txt).

const WEIGHTS = [400, 500, 700, 900] as const;
const fonts = Promise.all(WEIGHTS.map(async weight => ({ name: 'Roboto', data: await readFile(path.join(process.cwd(), `public/fonts/Roboto-${weight}.ttf`)), weight, style: 'normal' as const })));

/** The card as PNG bytes, `scale` times its named size. */
export async function cardPng({ layout, lines, size, brand, scale = 2 }: { layout: Layout; lines: Lines; size: SizeKey; brand: Brand; scale?: number }): Promise<Buffer> {
  const [w, h] = SIZES[size];
  const made = new ImageResponse(<div style={{ display: 'flex', width: w * scale, height: h * scale }}>
    <div style={{ display: 'flex', flexShrink: 0, width: w, height: h, transform: `scale(${scale})`, transformOrigin: 'top left' }}><KitCard layout={layout} lines={lines} size={size} brand={brand} /></div>
  </div>, { width: w * scale, height: h * scale, fonts: await fonts });
  return Buffer.from(await made.arrayBuffer());
}
