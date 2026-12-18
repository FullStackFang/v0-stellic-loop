import type { CSSProperties, ReactNode } from 'react';
import { qrGrid } from '@/lib/qr';
import { SIZES, type Layout, type Lines, type SizeKey } from '@/lib/kit/kit';

// The locked layouts of the Campaign kit (openspec tool-nat, design D1, D2). One component draws a card at its real
// pixel size, for the board (shown smaller) and for the downloaded PNG (through next/og). So it uses only what next/og
// draws: flex boxes, absolute positions, inline styles, pictures by address. The Event card, Save the date and Message
// follow the numbers of LaunchBrief's event-card.css, size by size; Series and Statement are redrawn from its posted kit.

export type Brand = { name: string; /** The line under the name in the lockup. */ sub: string; /** The logo's address: a path on the board, a data address in a PNG. */ logo: string | null;
  accent: string; deep: string; dark: string; amber: string; paper: string; ink: string };
export const DEFAULT_COLOURS = { accent: '#AC140F', deep: '#800902', dark: '#5E0700', amber: '#FFA53B', paper: '#FAF2E9', ink: '#18120F' } as const;

type Num = Record<string, number>;
const EVENT: Record<SizeKey, Num> = {
  '1080x1080': { px: 64, ht: 64, lg: 76, sf: 24, top: 232, hw: 952, ef: 24, em: 20, tf: 104, lf: 30, lm: 34, lw: 900, nf: 28, nm: 24, db: 64, kf: 19, km: 9, vf: 29 },
  '1920x1080': { px: 72, ht: 90, lg: 84, sf: 26, top: 288, hw: 1200, ef: 26, em: 22, tf: 116, lf: 34, lm: 40, lw: 1160, nf: 30, nm: 26, db: 90, kf: 20, km: 10, vf: 30 },
  '2160x1080': { px: 96, ht: 90, lg: 84, sf: 26, top: 300, hw: 1560, ef: 26, em: 22, tf: 116, lf: 34, lm: 40, lw: 1480, nf: 30, nm: 26, db: 90, kf: 20, km: 10, vf: 30 },
  '1200x630': { px: 52, ht: 44, lg: 54, sf: 17, top: 150, hw: 900, ef: 16, em: 12, tf: 66, lf: 21, lm: 20, lw: 820, nf: 19, nm: 16, db: 44, kf: 13, km: 6, vf: 21 },
};
const WIDE_MSG = { mp: 150, mg: 26, me: 54, mh: 120, mo: 360, mu: 120, mq: 48, rw: 140, rh: 6, qs: 320, qp: 24, bf: 38 };
const MESSAGE: Record<SizeKey, Num> = {
  '1080x1080': { mp: 80, mg: 22, me: 52, mh: 104, mo: 340, mu: 110, mq: 46, rw: 120, rh: 6, qs: 300, qp: 22, bf: 34 },
  '1920x1080': WIDE_MSG, '2160x1080': WIDE_MSG,
  '1200x630': { mp: 90, mg: 14, me: 26, mh: 60, mo: 170, mu: 60, mq: 30, rw: 90, rh: 5, qs: 200, qp: 16, bf: 22 },
};

const col: CSSProperties = { display: 'flex', flexDirection: 'column' };
const uri = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
/** A QR code as a picture, in the brand's dark ink on white, with no quiet zone: the white box around it is the zone. */
export function qrPicture(text: string, dark: string): string {
  const { size, dark: cells } = qrGrid(text);
  let path = '';
  cells.forEach((on, index) => { if (on) path += `M${index % size} ${Math.floor(index / size)}h1v1h-1z`; });
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><path d="${path}" fill="${dark}"/></svg>`);
}
const arrow = uri('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>');

/** A line of a card: `|` starts a new row and `*words*` take the accent colour. */
function Text({ text, accent, center, style }: { text: string; accent: string; center?: boolean; style: CSSProperties }) {
  return <div style={{ ...col, alignItems: center ? 'center' : 'flex-start', textAlign: center ? 'center' : 'left', ...style }}>
    {text.split('|').map((row, index) => {
      const parts = row.split('*');
      if (parts.length < 3) return <div key={index} style={{ display: 'flex' }}>{row.replaceAll('*', '') || ' '}</div>;
      // Odd pieces sit between two stars. Each word is its own box, so a row that mixes colours still wraps.
      return <div key={index} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: center ? 'center' : 'flex-start' }}>{parts.flatMap((part, at) => (part.match(/\S+\s*/g) ?? []).map((word, n) =>
        <span key={`${at}-${n}`} style={{ whiteSpace: 'pre', color: at % 2 ? accent : undefined }}>{word}</span>))}</div>;
    })}
  </div>;
}

function Lockup({ brand, size, logo, style }: { brand: Brand; size: number; logo: number; style?: CSSProperties }) {
  return <div style={{ display: 'flex', alignItems: 'center', fontSize: size, fontWeight: 900, lineHeight: 1.14, letterSpacing: size * 0.02, textTransform: 'uppercase', ...style }}>
    {/* eslint-disable-next-line @next/next/no-img-element -- a card is a picture file being drawn */}
    {brand.logo ? <img src={brand.logo} alt="" width={logo} height={logo} style={{ borderRadius: logo / 2, marginRight: logo * 0.26 }} />
      : <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: logo, height: logo, borderRadius: logo / 2, marginRight: logo * 0.26, background: brand.accent, color: '#fff', fontSize: logo * 0.5 }}>{brand.name.slice(0, 1)}</div>}
    <div style={col}><div style={{ display: 'flex' }}>{brand.name}</div>{brand.sub ? <div style={{ display: 'flex' }}>{brand.sub}</div> : null}</div>
  </div>;
}

function Crimson({ brand, w, h, children }: { brand: Brand; w: number; h: number; children: ReactNode }) {
  return <div style={{ position: 'relative', display: 'flex', flexShrink: 0, width: w, height: h, overflow: 'hidden', fontFamily: 'Roboto', color: '#fff', backgroundColor: brand.dark, backgroundImage: `linear-gradient(135deg, ${brand.deep}, #000000)` }}>{children}</div>;
}

function EventCard({ lines, size, brand, w, h }: Drawn) {
  const n = EVENT[size];
  return <Crimson brand={brand} w={w} h={h}>
    <Lockup brand={brand} size={n.sf} logo={n.lg} style={{ position: 'absolute', top: n.ht, left: n.px }} />
    <div data-block="" style={{ ...col, position: 'absolute', left: n.px, top: n.top, width: n.hw }}>
      {lines.eyebrow ? <div style={{ display: 'flex', marginBottom: n.em, fontSize: n.ef, fontWeight: 900, letterSpacing: n.ef * 0.15, textTransform: 'uppercase', color: brand.amber }}>{lines.eyebrow}</div> : null}
      <Text text={lines.title ?? ''} accent={brand.amber} style={{ fontSize: n.tf, fontWeight: 900, lineHeight: 0.92, letterSpacing: n.tf * -0.015, textTransform: 'uppercase' }} />
      {lines.lede ? <Text text={lines.lede} accent={brand.amber} style={{ maxWidth: n.lw, marginTop: n.lm, fontSize: n.lf, fontWeight: 500, lineHeight: 1.38 }} /> : null}
      {lines.note ? <div style={{ display: 'flex', marginTop: n.nm, fontSize: n.nf, fontWeight: 900, color: brand.amber }}>{lines.note}</div> : null}
    </div>
    {lines.when ? <div data-block="" style={{ ...col, position: 'absolute', left: n.px, bottom: n.db }}>
      <div style={{ display: 'flex', marginBottom: n.km, fontSize: n.kf, fontWeight: 900, letterSpacing: n.kf * 0.14, textTransform: 'uppercase', color: brand.amber }}>When</div>
      <div style={{ display: 'flex', fontSize: n.vf, fontWeight: 700, lineHeight: 1.16 }}>{lines.when}</div>
    </div> : null}
  </Crimson>;
}

function SaveTheDate({ lines, brand, w, h }: Drawn) {
  const up: CSSProperties = { display: 'flex', fontWeight: 900, textTransform: 'uppercase' };
  return <Crimson brand={brand} w={w} h={h}>
    <Lockup brand={brand} size={24} logo={76} style={{ position: 'absolute', top: 64, left: 64 }} />
    <div style={{ ...col, position: 'absolute', left: 64, top: 236, width: 952 }}>
      <div style={{ ...up, marginBottom: 26, fontSize: 26, letterSpacing: 7.3, color: brand.amber }}>{lines.eyebrow || 'Save the date'}</div>
      <div style={{ ...up, marginBottom: 6, fontSize: 40, letterSpacing: 7.2 }}>{lines.weekday}</div>
      <div style={{ ...up, fontSize: 232, lineHeight: 0.86, letterSpacing: -4.6 }}>{lines.bigDate}</div>
      <div style={{ display: 'flex', width: 132, height: 8, margin: '30px 0', background: brand.amber }} />
      <Text text={lines.title ?? ''} accent={brand.amber} style={{ fontSize: 66, fontWeight: 900, lineHeight: 0.96, letterSpacing: -0.66, textTransform: 'uppercase' }} />
      {lines.detail ? <div style={{ display: 'flex', marginTop: 26, fontSize: 32, fontWeight: 700 }}>{lines.detail}</div> : null}
      {lines.seats ? <div style={{ display: 'flex', marginTop: 12, fontSize: 30, fontWeight: 900, color: brand.amber }}>{lines.seats}</div> : null}
    </div>
  </Crimson>;
}

function MessageCard({ lines, size, brand, w, h }: Drawn) {
  const n = MESSAGE[size], e = EVENT[size], gap = { marginTop: n.mg };
  const parts: ReactNode[] = [];
  const add = (node: ReactNode) => parts.push(node);
  if (lines.eyebrow) add(<Text key="e" text={lines.eyebrow} accent={brand.amber} center style={{ fontSize: n.me, fontWeight: 900 }} />);
  if (lines.headline) add(<Text key="h" text={lines.headline} accent={brand.amber} center style={{ fontSize: n.mh, fontWeight: 900, lineHeight: 1.02, letterSpacing: n.mh * -0.02 }} />);
  if (lines.hero) add(<div key="o" style={{ display: 'flex', fontSize: n.mo, fontWeight: 900, lineHeight: 0.86, letterSpacing: n.mo * -0.03 }}>{lines.hero}</div>);
  if (lines.unit) add(<div key="u" style={{ display: 'flex', fontSize: n.mu, fontWeight: 900, lineHeight: 0.9, color: brand.amber }}>{lines.unit}</div>);
  if (lines.sub) add(<Text key="s" text={lines.sub} accent="#fff" center style={{ fontSize: n.mq, fontWeight: 900, color: brand.amber }} />);
  if (lines.body) add(<Text key="b" text={lines.body} accent={brand.amber} center style={{ maxWidth: w - n.mp * 2, fontSize: n.bf, fontWeight: 500, lineHeight: 1.4 }} />);
  if (lines.rule) add(<div key="r" style={{ display: 'flex', width: n.rw, height: n.rh, background: brand.amber }} />);
  if (lines.question) add(<Text key="q" text={lines.question} accent={brand.amber} center style={{ fontSize: n.mq, fontWeight: 900, lineHeight: 1.1 }} />);
  // eslint-disable-next-line @next/next/no-img-element
  if (lines.qr) add(<div key="c" style={{ display: 'flex', width: n.qs, height: n.qs, padding: n.qp, borderRadius: 18, background: '#fff' }}><img src={qrPicture(lines.qr, brand.dark)} alt="" width={n.qs - n.qp * 2} height={n.qs - n.qp * 2} /></div>);
  return <Crimson brand={brand} w={w} h={h}>
    <div style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, display: 'flex', backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0.14), rgba(0,0,0,0.42))' }} />
    {lines.lockup ? <Lockup brand={brand} size={e.sf} logo={e.lg} style={{ position: 'absolute', top: e.ht, left: e.px }} /> : null}
    <div style={{ ...col, position: 'absolute', left: 0, top: 0, width: w, height: h, alignItems: 'center', justifyContent: 'center', padding: `0 ${n.mp}px` }}>
      {parts.map((part, index) => <div key={index} style={{ display: 'flex', ...(index ? gap : {}) }}>{part}</div>)}
    </div>
  </Crimson>;
}

/** The cream cards share a frame: dotted paper, a faint seal, the lockup with a pill and date, and a foot. */
function Cream({ brand, w, h, k, pill, date, foot, ruled, children }: { brand: Brand; w: number; h: number; k: number; pill?: string; date?: string; foot?: string; ruled?: boolean; children: ReactNode }) {
  const s = (px: number) => px * k;
  return <div style={{ ...col, position: 'relative', flexShrink: 0, width: w, height: h, padding: `${s(56)}px ${s(64)}px ${s(64)}px`, overflow: 'hidden', fontFamily: 'Roboto', color: brand.ink, backgroundColor: brand.paper,
    backgroundImage: `radial-gradient(circle at ${s(14)}px ${s(14)}px, ${brand.deep}22 ${s(2.2)}px, transparent ${s(2.6)}px)`, backgroundSize: `${s(28)}px ${s(28)}px` }}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {brand.logo ? <img src={brand.logo} alt="" width={s(760)} height={s(760)} style={{ position: 'absolute', top: s(-330), right: s(-330), opacity: 0.09, borderRadius: s(380) }} /> : null}
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <Lockup brand={brand} size={s(25)} logo={s(76)} />
      <div style={{ ...col, alignItems: 'flex-end' }}>
        {pill ? <div style={{ display: 'flex', padding: `${s(15)}px ${s(22)}px`, fontSize: s(26), fontWeight: 900, textTransform: 'uppercase', color: '#fff', background: brand.deep }}>{pill}</div> : null}
        {date ? <div style={{ display: 'flex', marginTop: s(14), fontSize: s(22), fontWeight: 500 }}>{date}</div> : null}
      </div>
    </div>
    {children}
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', fontSize: s(ruled ? 30 : 29), fontWeight: 900, lineHeight: 1.28, textTransform: 'uppercase', ...(ruled ? { paddingTop: s(34), borderTop: `${Math.max(2, s(3))}px solid ${brand.accent}`, color: brand.accent } : {}) }}>
      <Text text={foot ?? ''} accent={brand.accent} style={{}} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {ruled ? null : <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: s(130), height: s(130), borderRadius: s(65), background: brand.accent }}><img src={arrow} alt="" width={s(46)} height={s(46)} /></div>}
    </div>
  </div>;
}

function SeriesCard({ lines, brand, w, h }: Drawn) {
  const k = h / 1080, s = (px: number) => px * k, longest = Math.max(...(lines.big ?? '').replaceAll('*', '').split('|').map(row => row.length), 1);
  const big = lines.num ? 148 : longest <= 8 ? 196 : longest <= 12 ? 150 : 100;
  return <Cream brand={brand} w={w} h={h} k={k} pill={lines.pill} date={lines.date} foot={lines.foot}>
    <div style={{ ...col, flex: 1, justifyContent: 'center', fontWeight: 900, textTransform: 'uppercase' }}>
      {lines.num ? <div style={{ display: 'flex', marginLeft: s(-8), fontSize: s(500), lineHeight: 0.86, color: brand.accent }}>{lines.num}</div> : null}
      <Text text={lines.big ?? ''} accent={brand.accent} style={{ marginTop: lines.num ? s(40) : 0, fontSize: s(big), lineHeight: 1, letterSpacing: s(big) * -0.022 }} />
      {lines.sub ? <Text text={lines.sub} accent={brand.accent} style={{ marginTop: s(44), fontSize: s(58), letterSpacing: s(-0.6) }} /> : null}
    </div>
  </Cream>;
}

function StatementCard({ lines, brand, w, h }: Drawn) {
  const k = h / 1080, s = (px: number) => px * k;
  return <Cream brand={brand} w={w} h={h} k={k} foot={lines.foot} ruled>
    <div style={{ ...col, flex: 1, paddingTop: s(62) }}>
      {lines.eyebrow ? <div style={{ display: 'flex', fontSize: s(20), fontWeight: 900, textTransform: 'uppercase', color: brand.accent }}>{lines.eyebrow}</div> : null}
      <Text text={lines.title ?? ''} accent={brand.accent} style={{ marginTop: s(22), fontSize: s(100), fontWeight: 900, lineHeight: 1.03, letterSpacing: s(-1.5), textTransform: 'uppercase' }} />
      <div style={{ ...col, marginTop: s(62), fontSize: s(26), lineHeight: 1.4 }}>
        {(lines.body ?? '').split('|').filter(Boolean).map((pair, index) => { const cut = pair.indexOf(':'), lead = cut > 0 ? pair.slice(0, cut) : '', rest = cut > 0 ? pair.slice(cut + 1).trim() : pair;
          return <div key={index} style={{ ...col, marginTop: index ? s(22) : 0 }}>{lead ? <div style={{ display: 'flex', fontWeight: 700 }}>{lead}</div> : null}<div style={{ display: 'flex' }}>{rest}</div></div>; })}
      </div>
    </div>
  </Cream>;
}

type Drawn = { lines: Lines; size: SizeKey; brand: Brand; w: number; h: number };
const DRAW: Record<Layout, (props: Drawn) => ReactNode> = { event: EventCard, savedate: SaveTheDate, message: MessageCard, series: SeriesCard, statement: StatementCard };

/** One card at its real pixel size. `lines` are the lines as this size words them. */
export function KitCard({ layout, lines, size, brand }: { layout: Layout; lines: Lines; size: SizeKey; brand: Brand }) {
  const [w, h] = SIZES[size], Draw = DRAW[layout];
  return <Draw lines={lines} size={size} brand={brand} w={w} h={h} />;
}
