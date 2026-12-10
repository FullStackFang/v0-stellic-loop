'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { inkBlot } from '@/lib/campus/ink-blot';
import type { MapTie, TieMap as Data } from '@/lib/people/tie-map';
import './tie-map.css';

// The organizer's tie map (openspec people-graph D18), picked as A "Paper, press" from public/demo/mockups-tie-map.html.
// One canvas: every person an ink blot with their face, placed by the server; no lines until a blot is pressed. Nothing
// moves on its own: frames are drawn only while the organizer drags, zooms, glides to a searched name, or a press fades in.

const TIE = ['', 'Name', 'Chat', 'Comes for'];
const TURN = Math.PI * 2;
/** The campus tokens as hex, for the canvas. */
const PAL = { field: '#e9fb5b', action: '#1f5ea6', ink: '#14274b', paper: '#fdfdf8', guess: '#b7c0cd', said: '#f09e33', did: '#1a5fb8' };
const TRUST = { guess: 0, said: 1, did: 2 } as const;
const WIDTH = [0, 1.3, 2.4, 3.8];
const FONT = 'Archivo, system-ui, sans-serif';

/** One blot with its face, drawn into a square `px` across: the shared ink blot, the face over its middle. */
function paint(x: CanvasRenderingContext2D, seed: string, face: HTMLImageElement | null, px: number) {
  const blot = inkBlot(seed), dots = (list: readonly (readonly [number, number, number])[]) => { for (const [cx, cy, r] of list) { x.beginPath(); x.arc(cx, cy, r, 0, TURN); x.fill(); } };
  x.save(); x.translate(px / 2, px / 2); x.scale(px / 168, px / 168);
  x.fillStyle = PAL.field; x.fill(new Path2D(blot.school)); dots(blot.schoolDrops);
  x.fillStyle = PAL.action; x.globalAlpha = .42; x.fill(new Path2D(blot.seep), 'evenodd'); x.globalAlpha = 1; x.fill(new Path2D(blot.dark), 'evenodd'); dots(blot.darkDrops);
  if (face?.naturalWidth) {

    x.drawImage(face, -52, -52, 104, 104);
  }
  x.restore();
}

type Cam = { x: number; y: number; k: number };

export function TieMap({ data, peopleHref }: { data: Data; peopleHref: string }) {
  const P = data.people, n = P.length;
  // Worked out once: each person's ties out and in, how many would come for them, who has no tie yet.
  const graph = useMemo(() => {
    const outT: MapTie[][] = P.map(() => []), inT: MapTie[][] = P.map(() => []);
    for (const tie of data.ties) { outT[tie.a].push(tie); inT[tie.b].push(tie); }
    const fresh = new Set(P.map((_, i) => i).filter(i => !outT[i].length && !inT[i].length));
    const byGroup = data.groups.map(() => [] as number[]);
    P.forEach((person, i) => { for (const g of person.groups) byGroup[g].push(i); });
    const hcell = 90, hit = new Map<number, number[]>();
    P.forEach((person, i) => { const k = Math.floor(person.x / hcell) * 65536 + Math.floor(person.y / hcell); const c = hit.get(k); if (c) c.push(i); else hit.set(k, [i]); });
    return { outT, inT, fresh, byGroup, hit, hcell };
  }, [P, data.ties, data.groups]);

  const [sliceKey, setSliceKey] = useState('all');
  const [sel, setSel] = useState<number | null>(null);
  const [faces, setFaces] = useState<string[] | null>(null);
  const [find, setFind] = useState('');
  const [more, setMore] = useState<Record<string, boolean>>({});
  const slice = useMemo(() => { const s = data.slices.find(each => each.key === sliceKey); return s ? new Set(s.ids) : null; }, [data.slices, sliceKey]);
  const inS = useCallback((i: number) => !slice || slice.has(i), [slice]);

  const canvas = useRef<HTMLCanvasElement>(null);
  // What the canvas draws from, kept outside React so a frame never waits on a render.
  const live = useRef({ sel: null as number | null, slice: null as Set<number> | null, selT: 0, hover: -1, cam: { x: 0, y: 0, k: 1 } as Cam, tween: null as null | { a: Cam; b: Cam; t0: number }, W: 0, H: 0, dpr: 1, raf: 0, big: [] as HTMLCanvasElement[], small: [] as HTMLCanvasElement[] });
  const kick = useRef(() => {});

  /** The middle of the free paper between the panels. */
  const mid = useCallback(() => {
    const { W, H } = live.current;
    if (typeof window === 'undefined' || window.innerWidth < 900) return [W / 2, H / 2, W - 20, H - 20];
    const l = 280, r = W - 364; return [(l + r) / 2, (64 + H - 70) / 2, r - l, H - 140];
  }, []);
  const toS = useCallback((x: number, y: number, c = live.current.cam) => { const [mx, my] = mid(); return [(x - c.x) * c.k + mx, (y - c.y) * c.k + my]; }, [mid]);
  const toW = useCallback((sx: number, sy: number, c = live.current.cam) => { const [mx, my] = mid(); return [(sx - mx) / c.k + c.x, (sy - my) / c.k + c.y]; }, [mid]);
  const fit = useCallback((ids: number[]) => {
    if (!ids.length) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const i of ids) { const r = P[i].r * 1.7; x0 = Math.min(x0, P[i].x - r); x1 = Math.max(x1, P[i].x + r); y0 = Math.min(y0, P[i].y - r); y1 = Math.max(y1, P[i].y + r); }
    const [, , w, h] = mid();
    live.current.cam = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: Math.min(2.2, Math.min(w / (x1 - x0), h / (y1 - y0)) * .94) };
    live.current.tween = null; kick.current();
  }, [P, mid]);

  // The pictures: each face loaded, then drawn once on its blot at two sizes; a frame only copies them.
  useEffect(() => {
    let gone = false;
    // Six at a time, each tried twice, so a slow or refused picture never leaves a blot bare.
    const one = (src: string) => new Promise<HTMLImageElement | null>(done => { const im = new Image(); im.onload = () => done(im); im.onerror = () => done(null); im.src = src; });
    const images: (HTMLImageElement | null)[] = P.map(() => null); let at = 0;
    const lane = async () => { while (at < P.length && !gone) { const i = at++; images[i] = await one(P[i].face) ?? await one(`${P[i].face}?again=1`); } };
    Promise.all(Array.from({ length: 6 }, lane))
      .then(async () => {
        await document.fonts?.load(`650 12px ${FONT}`).catch(() => null);
        if (gone) return;
        const draw = (i: number, px: number) => { const c = document.createElement('canvas'); c.width = c.height = px; paint(c.getContext('2d')!, P[i].id, images[i], px); return c; };
        live.current.big = P.map((_, i) => draw(i, 192));
        live.current.small = P.map((_, i) => draw(i, 64));
        setFaces(P.map((_, i) => draw(i, 96).toDataURL()));
      });
    return () => { gone = true; };
  }, [P]);

  // Drawing, pressing, dragging and zooming.
  useEffect(() => {
    const cv = canvas.current; if (!cv) return;
    const ctx = cv.getContext('2d')!, L = live.current;
    const strokes = (id: number, alpha: number) => {
      const zk = Math.min(1.6, Math.max(.7, Math.pow(L.cam.k, .35))), seen = new Set<number>(), draws: [number, number, MapTie['s'], number][] = [];
      for (const o of [...graph.outT[id].map(t => t.b), ...graph.inT[id].map(t => t.a)]) {
        if (seen.has(o) || (L.slice && !L.slice.has(o))) continue; seen.add(o);
        const ab = graph.outT[id].find(t => t.b === o), ba = graph.outT[o].find(t => t.b === id), la = ab?.l ?? 0, lb = ba?.l ?? 0, l = Math.max(la, lb);
        const top = la > lb ? ab! : lb > la ? ba! : TRUST[ab!.s] >= TRUST[(ba ?? ab)!.s] ? ab! : ba!;
        draws.push([o, l, top.s, l === 3 && la !== lb ? (la > lb ? o : id) : -1]);
      }
      draws.sort((x, y) => TRUST[x[2]] - TRUST[y[2]]);
      ctx.lineCap = 'round';
      for (const [o, l, s, to] of draws) {
        let [ax, ay] = toS(P[id].x, P[id].y), [bx, by] = toS(P[o].x, P[o].y);
        if (to === id) [ax, ay, bx, by] = [bx, by, ax, ay];
        const from = to === id ? o : id, at = to === id ? id : o, d = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / d, uy = (by - ay) / d;
        const w = WIDTH[l] * zk, head = to >= 0 ? 5 + w * 2.2 : 0, ra = P[from].r * L.cam.k * 1.02, rb = P[at].r * L.cam.k * 1.02;
        ax += ux * ra; ay += uy * ra; const ex = bx - ux * (rb + 2), ey = by - uy * (rb + 2);
        ctx.globalAlpha = alpha; ctx.strokeStyle = ctx.fillStyle = PAL[s]; ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ex - ux * head * .8, ey - uy * head * .8); ctx.stroke();
        if (head) { ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - ux * head - uy * head * .6, ey - uy * head + ux * head * .6); ctx.lineTo(ex - ux * head + uy * head * .6, ey - uy * head - ux * head * .6); ctx.closePath(); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
    };
    const pill = (text: string, x: number, y: number, size = 12.5) => {
      ctx.font = `650 ${size}px ${FONT}`; const w = ctx.measureText(text).width + 22, h = size + 12;
      ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2); ctx.fill();
      ctx.fillStyle = PAL.paper; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + .5);
    };
    const draw = () => {
      const { W, H, dpr, sel, slice: S, cam } = L;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = PAL.paper; ctx.fillRect(0, 0, W, H);
      if (!L.big.length) return;
      const rel = new Set<number>();
      if (sel != null) { rel.add(sel); for (const t of graph.outT[sel]) if (!S || S.has(t.b)) rel.add(t.b); for (const t of graph.inT[sel]) if (!S || S.has(t.a)) rel.add(t.a); }
      const one = (i: number, alpha: number) => {
        const [sx, sy] = toS(P[i].x, P[i].y), s = P[i].r * 3.36 * cam.k;
        if (sx < -s || sx > W + s || sy < -s || sy > H + s) return;
        ctx.globalAlpha = alpha; ctx.drawImage(s * dpr <= 64 ? L.small[i] : L.big[i], sx - s / 2, sy - s / 2, s, s);
      };
      for (let i = 0; i < n; i++) if (!rel.has(i)) one(i, S && !S.has(i) ? .08 : sel != null ? .16 : 1);
      ctx.globalAlpha = 1;
      if (sel != null) {
        strokes(sel, Math.min(1, (performance.now() - L.selT) / 150));
        for (const i of rel) if (i !== sel) one(i, 1);
        ctx.save(); ctx.shadowColor = 'rgba(10,20,40,.35)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4; one(sel, 1); ctx.restore();
      }
      ctx.globalAlpha = 1;
      // Names: zoomed in, the pressed one, the one under the pointer.
      if (cam.k > 1) {
        ctx.font = `620 ${Math.min(13, 10 + cam.k)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round'; ctx.lineWidth = 3.5; ctx.strokeStyle = PAL.paper; ctx.fillStyle = PAL.ink;
        for (let i = 0; i < n; i++) {
          if (i === sel || (S && !S.has(i)) || (sel != null && !rel.has(i))) continue;
          const [sx, sy] = toS(P[i].x, P[i].y); if (sx < 0 || sx > W || sy < 0 || sy > H) continue;
          const yy = sy + P[i].r * cam.k * 1.42; ctx.strokeText(P[i].first, sx, yy); ctx.fillText(P[i].first, sx, yy);
        }
      }
      if (sel != null) { const [sx, sy] = toS(P[sel].x, P[sel].y); pill(P[sel].name, sx, sy + P[sel].r * cam.k * 1.55 + 10, 13); }
      if (L.hover >= 0 && L.hover !== sel) { const [sx, sy] = toS(P[L.hover].x, P[L.hover].y); pill(P[L.hover].name, sx, sy - P[L.hover].r * cam.k * 1.5 - 12); }
    };
    const tick = () => {
      const now = performance.now(); let busy = false;
      if (L.tween) {
        const p = Math.min(1, (now - L.tween.t0) / 300), e = 1 - Math.pow(1 - p, 3), { a, b } = L.tween;
        L.cam = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, k: a.k + (b.k - a.k) * e };
        if (p < 1) busy = true; else { L.cam = { ...b }; L.tween = null; }
      }
      if (L.sel != null && now - L.selT < 150) busy = true;
      L.raf = busy ? requestAnimationFrame(tick) : 0; draw();
    };
    kick.current = () => { if (!L.raf) L.raf = requestAnimationFrame(tick); };

    const pick = (sx: number, sy: number) => {
      const [wx, wy] = toW(sx, sy), c = graph.hcell, cx = Math.floor(wx / c), cy = Math.floor(wy / c); let best = -1, bd = Infinity;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const i of graph.hit.get((cx + dx) * 65536 + cy + dy) ?? []) {
        const d = Math.hypot(P[i].x - wx, P[i].y - wy) / (P[i].r * 1.15); if (d < 1 && d < bd) { bd = d; best = i; }
      }
      return best;
    };
    const zoomAt = (sx: number, sy: number, f: number) => {
      const k = Math.max(.2, Math.min(4, L.cam.k * f)), [wx, wy] = toW(sx, sy), [mx, my] = mid();
      L.cam = { k, x: wx - (sx - mx) / k, y: wy - (sy - my) / k }; L.tween = null; kick.current();
    };
    const box = () => cv.getBoundingClientRect();
    const pts = new Map<number, [number, number]>(); let down: { x: number; y: number; moved: boolean } | null = null, pinch: { d: number; k: number } | null = null;
    const onDown = (e: PointerEvent) => {
      cv.setPointerCapture(e.pointerId); const x = e.clientX - box().left, y = e.clientY - box().top; pts.set(e.pointerId, [x, y]);
      if (pts.size === 1) down = { x, y, moved: false }; else { down = null; const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), k: L.cam.k }; }
    };
    const onMove = (e: PointerEvent) => {
      const x = e.clientX - box().left, y = e.clientY - box().top, p = pts.get(e.pointerId);
      if (p && pts.size === 2 && pinch) { pts.set(e.pointerId, [x, y]); const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, pinch.k * d / pinch.d / L.cam.k); return; }
      if (p && down) {
        const dx = x - p[0], dy = y - p[1]; pts.set(e.pointerId, [x, y]);
        if (Math.hypot(x - down.x, y - down.y) > 4) down.moved = true;
        if (down.moved) { L.tween = null; cv.classList.add('drag'); L.cam = { ...L.cam, x: L.cam.x - dx / L.cam.k, y: L.cam.y - dy / L.cam.k }; kick.current(); }
        return;
      }
      const h = pick(x, y); if (h !== L.hover) { L.hover = h; cv.classList.toggle('over', h >= 0); kick.current(); }
    };
    const onUp = (e: PointerEvent) => {
      const was = pts.delete(e.pointerId); cv.classList.remove('drag'); if (pts.size < 2) pinch = null;
      if (was && down && !down.moved) { const h = pick(e.clientX - box().left, e.clientY - box().top); setSel(h >= 0 ? h : null); }
      if (!pts.size) down = null;
    };
    const onLeave = () => { if (L.hover >= 0) { L.hover = -1; kick.current(); } };
    const onWheel = (e: WheelEvent) => { e.preventDefault(); zoomAt(e.clientX - box().left, e.clientY - box().top, Math.exp(-e.deltaY * .0016)); };
    cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp); cv.addEventListener('pointerleave', onLeave); cv.addEventListener('wheel', onWheel, { passive: false });
    let first = true;
    const size = () => {
      const r = cv.getBoundingClientRect(); L.dpr = Math.min(2, devicePixelRatio || 1); L.W = r.width; L.H = r.height;
      cv.width = Math.round(r.width * L.dpr); cv.height = Math.round(r.height * L.dpr);
      if (first) { first = false; fit(P.map((_, i) => i)); } else kick.current();
    };
    const watch = new ResizeObserver(size); watch.observe(cv);
    return () => {
      watch.disconnect(); cancelAnimationFrame(L.raf); L.raf = 0;
      cv.removeEventListener('pointerdown', onDown); cv.removeEventListener('pointermove', onMove); cv.removeEventListener('pointerup', onUp);
      cv.removeEventListener('pointercancel', onUp); cv.removeEventListener('pointerleave', onLeave); cv.removeEventListener('wheel', onWheel);
    };
  }, [P, n, graph, toS, toW, mid, fit]);

  // The canvas follows the pressed person and the slice; the faces arriving draw the first picture.
  useEffect(() => { live.current.sel = sel; live.current.selT = performance.now(); kick.current(); }, [sel]);
  useEffect(() => { live.current.slice = slice; kick.current(); }, [slice]);
  useEffect(() => { kick.current(); }, [faces]);

  const onScreen = (i: number) => { const [sx, sy] = toS(P[i].x, P[i].y), { W, H } = live.current; return sx > 270 && sx < W - 360 && sy > 70 && sy < H - 80; };
  /** Press someone from a panel: they are shown, jumping there if off the paper, gliding there from a search. */
  const choose = (i: number, how: 'pill' | 'search') => {
    if (!inS(i)) chooseSlice('all', false);
    setMore({}); setSel(i); setFind('');
    const L = live.current, b = { x: P[i].x, y: P[i].y, k: Math.max(L.cam.k, n >= 300 ? .9 : L.cam.k) };
    if (how === 'search') { L.tween = { a: { ...L.cam }, b, t0: performance.now() }; kick.current(); }
    else if (!onScreen(i)) { L.cam = b; kick.current(); }
  };
  const chooseSlice = (key: string, refit = true) => {
    setSliceKey(key);
    const s = data.slices.find(each => each.key === key), ids = s ? s.ids : P.map((_, i) => i);
    if (sel != null && s && !s.ids.includes(sel)) setSel(null);
    if (refit) { live.current.slice = s ? new Set(s.ids) : null; fit(ids); }
  };

  const face = (i: number, big?: boolean) =>
    // eslint-disable-next-line @next/next/no-img-element
    <img className={big ? 'tm-fb big' : 'tm-fb'} src={faces?.[i] ?? P[i].face} alt="" />;
  const ids = slice ? [...slice] : P.map((_, i) => i);
  const in3 = (i: number) => graph.inT[i].filter(t => t.l === 3 && inS(t.a)).length;
  const introducers = (i: number) => { const g = P[i].groups[0]; return g === undefined ? [] : graph.byGroup[g].filter(o => o !== i && !graph.fresh.has(o) && inS(o)).slice(0, 2); };
  const top = ids.map(i => [i, in3(i)] as const).filter(([, c]) => c > 0).sort((x, y) => y[1] - x[1]).slice(0, 5);
  const fresh = ids.filter(i => graph.fresh.has(i));
  const hist = [0, 0, 0, 0, 0, 0]; for (const i of ids) hist[Math.min(5, in3(i))]++;
  const histMax = Math.max(...hist.map(Math.sqrt)) || 1;
  const hits = find.trim().length < 2 ? [] : P.map((_, i) => i).filter(i => P[i].name.toLowerCase().includes(find.trim().toLowerCase())).slice(0, 6);
  const allIds = () => P.map((_, i) => i);

  const tags = (t: MapTie, mutual: boolean) => <>
    {mutual && <span className="tm-tg each">each other</span>}
    {t.s === 'guess' ? <span className="tm-tg guess">your guess</span> : t.s === 'said' ? <span className="tm-tg said">said in “I’m in if”</span>
      : <span className="tm-tg did">{t.n ? `out together ${t.n}×` : 'kept a pact'}</span>}
    {t.g && t.g !== t.l ? <><span className="tm-over">over</span><span className="tm-tg was">your guess: {TIE[t.g]}</span></> : null}
  </>;
  const list = (key: string, arr: MapTie[], who: 'a' | 'b', mut: Set<number>, none: string) => {
    if (!arr.length) return <p className="tm-empty">{none}</p>;
    const shown = more[key] ? arr : arr.slice(0, 4);
    return <>
      {shown.map(t => <button key={t[who]} className="tm-row" onClick={() => choose(t[who], 'pill')}>{face(t[who])}<b>{P[t[who]].name}</b><span className="tm-tags">{tags(t, mut.has(t[who]))}</span></button>)}
      {arr.length > 4 && <button className="tm-more" onClick={() => setMore(m => ({ ...m, [key]: !m[key] }))}>{more[key] ? 'Fewer' : `${arr.length - 4} more`}</button>}
    </>;
  };

  const card = () => {
    if (sel == null) return <div className="tm-card hi tm-pc"><span className="tm-tab lime">Picked</span>
      <p className="tm-hint">{data.ties.length ? 'Press any blot to see who they come for and who comes for them. Press the paper again to clear it.'
        : 'No ties marked yet. Mark who knows whom on each person’s card in People; what people say and do fills in the rest. Press any blot to see them.'}</p></div>;
    const p = P[sel];
    const head = <div className="tm-head">{p.photo
      // eslint-disable-next-line @next/next/no-img-element
      ? <span className="tm-photo"><img src={p.photo} alt="" />{face(sel)}</span> : face(sel, true)}<div><h2>{p.name}</h2><div className="tm-gs">
      {p.groups.map(g => <span key={g} className="tm-gch">{data.groups[g]}</span>)}
      {p.pull === 3 && <span className="tm-gch mark">You marked: pulls people in</span>}
      <a className="tm-gch go" href={peopleHref + p.id}>Mark their ties</a>
    </div></div></div>;
    if (graph.fresh.has(sel)) {
      const via = introducers(sel);
      return <div className="tm-card hi tm-pc"><span className="tm-tab lime">Picked</span>{head}
        <div className="tm-intro">{via.length ? <><b>New to {data.groups[p.groups[0]]}.</b> A hello from someone they already share it with is the quickest way in.
          <div className="tm-pps">{via.map(o => <button key={o} className="tm-pp sm" onClick={() => choose(o, 'pill')}>{face(o)}<b>{P[o].name}</b></button>)}</div></>
          : <><b>No ties yet.</b> Nobody has marked who {p.first} knows, and they have not been out with anyone through Loopd.</>}</div></div>;
    }
    const outs = graph.outT[sel].filter(t => t.l === 3 && inS(t.b)), ins = graph.inT[sel].filter(t => t.l === 3 && inS(t.a));
    const mut = new Set(outs.filter(t => ins.some(u => u.a === t.b)).map(t => t.b));
    const near = new Map<number, number>();
    for (const t of graph.outT[sel]) if (t.l < 3 && inS(t.b) && !ins.some(u => u.a === t.b)) near.set(t.b, Math.max(near.get(t.b) ?? 0, t.l));
    for (const t of graph.inT[sel]) if (t.l < 3 && inS(t.a) && !outs.some(u => u.b === t.a)) near.set(t.a, Math.max(near.get(t.a) ?? 0, t.l));
    const chat = [...near].filter(([, l]) => l === 2).map(([o]) => o), know = [...near].filter(([, l]) => l === 1).map(([o]) => o);
    return <div className="tm-card hi tm-pc"><span className="tm-tab lime">Picked <small>{slice ? 'this slice' : 'everyone'}</small></span>{head}
      <section className="tm-sec"><span className="tm-sub">{p.first} comes for <small>{outs.length}</small></span>{list('out', outs, 'b', mut, 'Not marked for anyone yet')}</section>
      <section className="tm-sec"><span className="tm-sub">Come for them <small>{ins.length}</small></span>{list('in', ins, 'a', mut, 'No one marked yet')}</section>
      <section className="tm-sec"><span className="tm-sub">Nearby <small>{chat.length + know.length}</small></span>
        <div className="tm-stackrow">
          <span className="tm-stack">{chat.slice(0, 5).map(o => <button key={o} onClick={() => choose(o, 'pill')} aria-label={P[o].name}>{face(o)}</button>)}</span>{chat.length} would chat
          <span className="tm-stack">{know.slice(0, 4).map(o => <button key={o} onClick={() => choose(o, 'pill')} aria-label={P[o].name}>{face(o)}</button>)}</span>{know.length} know by name
        </div></section></div>;
  };

  const line = (col: string, w: number, arrow?: boolean) => <svg width="30" height="10" viewBox="0 0 30 10" aria-hidden><line x1="2" y1="5" x2={arrow ? 21 : 28} y2="5" stroke={col} strokeWidth={w} strokeLinecap="round" />{arrow && <path d="M29 5L20 0.5V9.5Z" fill={col} />}</svg>;
  const zoom = (f: number) => { const L = live.current, [mx, my] = mid(), k = Math.max(.2, Math.min(4, L.cam.k * f)), [wx, wy] = toW(mx, my); L.cam = { k, x: wx, y: wy }; L.tween = null; kick.current(); };

  return <div className="tm">
    <div className="tm-stage"><canvas ref={canvas} aria-label="Tie map: press a blot to see their ties" /></div>
    <div className="tm-top">
      <div className="tm-seg" aria-label="Who to show">
        <button aria-pressed={sliceKey === 'all'} onClick={() => chooseSlice('all')}>Everyone <small>{n}</small></button>
        {data.slices.map(s => <button key={s.key} aria-pressed={sliceKey === s.key} onClick={() => chooseSlice(s.key)}>{s.label} <small>{s.ids.length}</small></button>)}
      </div>
      <div className="tm-find">
        <label><b>Find</b><input value={find} onChange={e => setFind(e.target.value)} placeholder="a name" autoComplete="off"
          onKeyDown={e => { if (e.key === 'Enter' && hits.length) choose(hits[0], 'search'); if (e.key === 'Escape') setFind(''); }} /></label>
        {hits.length > 0 && <div className="tm-hits">{hits.map(i => <button key={i} className="tm-pp" onClick={() => choose(i, 'search')}>{face(i)}<span className="tm-who"><b>{P[i].name}</b>{P[i].groups.length > 0 && <small>{data.groups[P[i].groups[0]]}</small>}</span></button>)}</div>}
      </div>
    </div>
    <aside className="tm-left">
      <div className="tm-card tm-rail"><span className="tm-tab">Ask first <small>most come for them</small></span>
        {top.length ? <div className="tm-list">{top.map(([i, c]) => <button key={i} className="tm-pp" aria-pressed={i === sel} onClick={() => choose(i, 'pill')}>{face(i)}<span className="tm-who"><b>{P[i].name}</b><small>{c} come for them</small></span><span className="tm-n3">{c}</span></button>)}</div>
          : <p className="tm-empty">Nobody marked “Comes for” yet.</p>}
      </div>
      <div className="tm-card tm-rail"><span className="tm-tab">New faces to introduce</span>
        {fresh.length ? <>{(more.fresh ? fresh : fresh.slice(0, 3)).map(i => {
          const via = introducers(i);
          return <div key={i} className="tm-nf"><button className="tm-pp" aria-pressed={i === sel} onClick={() => choose(i, 'pill')}>{face(i)}<span className="tm-who"><b>{P[i].name}</b><small>{P[i].groups.length ? `new to ${data.groups[P[i].groups[0]]}` : 'no ties yet'}</small></span></button>
            {via.length > 0 && <div className="tm-via">via {via.map(o => <button key={o} className="tm-pp sm" onClick={() => choose(o, 'pill')}>{face(o)}<b>{P[o].first}</b></button>)}</div>}</div>;
        })}{fresh.length > 3 && <button className="tm-more" onClick={() => setMore(m => ({ ...m, fresh: !m.fresh }))}>{more.fresh ? 'Fewer' : `${fresh.length - 3} more new faces`}</button>}</>
          : <p className="tm-empty">Everyone here has someone already.</p>}
      </div>
    </aside>
    <aside className="tm-right">{card()}</aside>
    <div className="tm-bottom">
      <div className="tm-card tm-key"><span className="tm-tab lime">How many come for each person</span>
        <div className="tm-hist">{hist.map((v, i) => <span key={i}><i style={{ height: Math.max(2, Math.sqrt(v) / histMax * 26) }} />{i === 5 ? '5+' : i}</span>)}</div>
        <div className="tm-lines"><span>{line(PAL.guess, 3)}your guess</span><span>{line(PAL.said, 3)}said</span><span>{line(PAL.did, 3.5)}did</span><span>{line(PAL.ink, 3.5, true)}comes for</span></div>
      </div>
      <div className="tm-zoom"><button onClick={() => zoom(1.5)} aria-label="Zoom in">+</button><button onClick={() => zoom(1 / 1.5)} aria-label="Zoom out">&minus;</button><button onClick={() => fit(slice ? [...slice] : allIds())}>Fit</button></div>
    </div>
  </div>;
}
