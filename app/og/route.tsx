import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { OG_SIZE } from '@/lib/og';

// The picture a shared link shows when its page has none of its own (lib/share-preview.ts): the wordmark, the title
// large and one line under it. A PNG of a few tens of KB, which WhatsApp shows; the same address always draws the same.
const font = readFile(join(process.cwd(), 'public/fonts/Archivo-Black.ttf'));

export async function GET(request: Request) {
  const at = new URL(request.url).searchParams;
  const title = (at.get('t') ?? '').trim().slice(0, 90) || 'Loopd', line = (at.get('s') ?? '').trim().slice(0, 120);
  const size = title.length > 48 ? 64 : title.length > 26 ? 84 : 104;
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '72px 84px', background: '#A4493A', color: '#FFF6EE', fontFamily: 'Archivo' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 34 }}>
        <div style={{ display: 'flex', width: 30, height: 30, borderRadius: 99, border: '7px solid #F6B08F' }} />Loopd
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
        <div style={{ display: 'flex', fontSize: size, lineHeight: 1.02, letterSpacing: '-0.02em' }}>{title}</div>
        {line && <div style={{ display: 'flex', fontSize: 34, lineHeight: 1.25, color: '#F6B08F' }}>{line}</div>}
      </div>
    </div>,
    { ...OG_SIZE, fonts: [{ name: 'Archivo', data: await font, weight: 900, style: 'normal' }], headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=604800' } },
  );
}
