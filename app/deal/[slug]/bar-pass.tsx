'use client';

import { useEffect, useState } from 'react';
import { usePressWait } from '@/components/loading/press-wait';

// The code a person shows at the bar, once they are in (public/demo/mockups-bar-code.html, "A, with B's card"): the
// bright card sits in the page, nothing to open. A running clock shows it is the live page. Download keeps it as a
// picture. "Wrapped" puts the night's fabric round the code and its bow on top; the code itself is never covered.

export type BarPassProps = {
  /** "$6 house draft" */
  headline: string;
  /** "Granny Annie's · today until 5 PM" */
  line: string;
  /** For the downloaded picture, which outlives "today": "Granny Annie's · Sat Dec 12 · 1 – 5 PM". */
  dated: string;
  name: string | null; face: number | null; place: number;
  /** The code's modules, row by row (lib/qr.ts qrGrid). */
  grid: { size: number; dark: boolean[] };
  art: { fabric: string; bow: string } | null;
  slug: string;
};

const QUIET = 3; // modules of cream round the code: room for a scanner to find its edge
const INK = '#0b4a24', EYE = '#8f1418', CREAM = '#fbf3df', GOLD = '#c9a03a';
const animal = (n: number) => `/animals/${String(n).padStart(2, '0')}.webp`;
const eye = (size: number, x: number, y: number) => x < 7 && y < 7 || x >= size - 7 && y < 7 || x < 7 && y >= size - 7;

/** The code as SVG: plain dark squares, or, wrapped, dark green dots with red corner eyes on cream. */
function Code({ grid, wrapped }: { grid: BarPassProps['grid']; wrapped: boolean }) {
  const { size, dark } = grid, w = size + QUIET * 2;
  if (!wrapped) {
    let d = '';
    dark.forEach((on, i) => { if (on) d += `M${i % size + QUIET} ${Math.floor(i / size) + QUIET}h1v1h-1z`; });
    return <svg viewBox={`0 0 ${w} ${w}`} shapeRendering="crispEdges" role="img" aria-label="Your code"><rect width={w} height={w} fill="#fff" /><path d={d} fill="#14141a" /></svg>;
  }
  const corners = [[0, 0], [size - 7, 0], [0, size - 7]];
  return <svg viewBox={`0 0 ${w} ${w}`} role="img" aria-label="Your code">
    <rect width={w} height={w} rx={2.4} fill={CREAM} />
    <rect x={0.6} y={0.6} width={w - 1.2} height={w - 1.2} rx={2} fill="none" stroke={GOLD} strokeWidth={0.35} />
    <g fill={INK}>{dark.map((on, i) => {
      const x = i % size, y = Math.floor(i / size);
      return on && !eye(size, x, y) ? <circle key={i} cx={x + QUIET + 0.5} cy={y + QUIET + 0.5} r={0.46} /> : null;
    })}</g>
    {corners.map(([x, y]) => <g key={`${x}-${y}`}>
      <rect x={x + QUIET + 0.5} y={y + QUIET + 0.5} width={6} height={6} rx={1.9} fill="none" stroke={EYE} strokeWidth={1} />
      <rect x={x + QUIET + 2} y={y + QUIET + 2} width={3} height={3} rx={0.9} fill={INK} />
    </g>)}
  </svg>;
}

function Clock() {
  const [now, setNow] = useState<string | null>(null);
  useEffect(() => {
    const show = () => setNow(new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' }));
    show();
    const tick = setInterval(show, 1000);
    return () => clearInterval(tick);
  }, []);
  return <span className="dl-pass-clock" aria-label="The time now"><i />{now ?? ' '}</span>;
}

const load = (src: string) => new Promise<HTMLImageElement>((done, fail) => { const img = new Image(); img.onload = () => done(img); img.onerror = fail; img.src = src; });

/** The card as one picture, drawn on this phone: the headline, the code, who it is and where. */
async function savePicture(p: BarPassProps) {
  const W = 1080, H = 1500, c = document.createElement('canvas'), x = c.getContext('2d')!;
  // The page's one font (Archivo): made ready before it is drawn, else the canvas falls back unseen.
  await Promise.all([800, 600].map(weight => document.fonts?.load(`${weight} 40px Archivo`).catch(() => null)));
  c.width = W; c.height = H;
  const word = (text: string, y: number, size: number, weight = 800) => { x.font = `${weight} ${size}px Archivo, system-ui, sans-serif`; x.textAlign = 'center'; x.fillStyle = '#0d2240'; x.fillText(text, W / 2, y); };
  x.fillStyle = '#eaff55'; x.fillRect(0, 0, W, H);
  word(p.headline, 170, 112); word(p.dated, 245, 42, 600);
  const box = 820, left = (W - box) / 2, top = 330;
  if (p.art) {
    const fabric = await load(p.art.fabric).catch(() => null);
    x.save(); x.beginPath(); x.roundRect(left - 40, top - 40, box + 80, box + 80, 60); x.clip();
    if (fabric) x.drawImage(fabric, left - 40, top - 40, box + 80, box + 80); else { x.fillStyle = '#136b34'; x.fill(); }
    x.restore();
  }
  // The code: the same SVG the page draws, put on the canvas as an image.
  const { size } = p.grid, svg = document.querySelector<SVGSVGElement>(`[data-pass="${p.slug}"] svg`);
  if (svg) {
    const img = await load(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`);
    x.drawImage(img, left, top, box, box);
  } else {
    const px = box / (size + QUIET * 2);
    x.fillStyle = '#fff'; x.fillRect(left, top, box, box); x.fillStyle = '#14141a';
    p.grid.dark.forEach((on, i) => { if (on) x.fillRect(left + (i % size + QUIET) * px, top + (Math.floor(i / size) + QUIET) * px, px, px); });
  }
  if (p.art) {
    const bow = await load(p.art.bow).catch(() => null);
    if (bow) { const bw = 360, bh = bw * bow.height / bow.width; x.save(); x.beginPath(); x.ellipse(W / 2, top - 30, bw * 0.48, bh * 0.46, 0, 0, Math.PI * 2); x.clip(); x.drawImage(bow, W / 2 - bw / 2, top - 30 - bh / 2, bw, bh); x.restore(); }
  }
  word(`${p.name ?? 'You'} · Code #${p.place}`, 1320, 60); word('Show this at the bar', 1395, 42, 600);
  const a = document.createElement('a');
  a.download = `${p.slug}-code.png`; a.href = c.toDataURL('image/png'); a.click();
}

export function BarPass(p: BarPassProps) {
  const [saving, setSaving] = useState(false);
  usePressWait(saving);
  return <div className="dl-pass" data-pass={p.slug}>
    <div className="dl-pass-card">
      <span className="dl-pass-tab">Show the bartender</span>
      <h2>{p.headline}<small>{p.line}</small></h2>
      <div className={`dl-pass-code${p.art ? ' wrapped' : ''}`} style={p.art ? { backgroundImage: `url(${p.art.fabric})` } : undefined}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a small fixed picture */}
        {p.art && <img className="dl-pass-bow" src={p.art.bow} alt="" />}
        <Code grid={p.grid} wrapped={!!p.art} />
      </div>
      <div className="dl-pass-row">
        <span className="dl-pass-who">
          {/* eslint-disable-next-line @next/next/no-img-element -- an icon from public/animals */}
          {p.face && <img src={animal(p.face)} alt="" />}
          <span>{p.name ?? 'You'}<small>Code #{p.place}</small></span>
        </span>
        <Clock />
      </div>
    </div>
    <button type="button" className="dl-b dl-pass-save" disabled={saving} onClick={() => { setSaving(true); savePicture(p).finally(() => setSaving(false)); }}>Download</button>
  </div>;
}
