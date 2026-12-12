import { expect, it } from 'vitest';
import QRCode from 'qrcode';
import { qrSvg } from '@/lib/qr';
import { GET } from '@/app/deal/[slug]/qr/route';

const get = (slug: string) => GET(new Request(`http://localhost/deal/${slug}/qr`), { params: Promise.resolve({ slug }) });

it('draws an SVG of the code for the text', async () => {
  const svg = await qrSvg('https://www.getloopdin.social/deal/humai-demo-day');
  expect(svg).toMatch(/^<svg[^>]*viewBox="0 0 (\d+) \1"/);
  // The same matrix the library makes for that text: 33 modules plus a quiet zone of 4 each side.
  expect(QRCode.create('https://www.getloopdin.social/deal/humai-demo-day', { errorCorrectionLevel: 'M' }).modules.size).toBe(33);
  expect(svg).toContain('viewBox="0 0 41 41"');
});

it('serves a deal\'s code as an SVG and refuses an unknown deal', async () => {
  const res = await get('humai-demo-day');
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toBe('image/svg+xml');
  expect(await res.text()).toBe(await qrSvg('https://www.getloopdin.social/deal/humai-demo-day?via=qr'));
  expect((await get('nope')).status).toBe(404);
});
