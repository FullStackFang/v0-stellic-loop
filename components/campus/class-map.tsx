'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ClassMap as MapData, Tie } from '@/lib/games/class-map';

// The class map (openspec club-games-nyt D10), ported from public/demo/mockups-class-map-mixed.html?look=wash: each
// classmate a pool of watercolour, a crowd's pools running into one wash, neighbouring crowds that share ties bleeding
// through a bridge, one gradient round you by angle, and red kept for your own ties. Every pool is drawn once into a
// half-size float layer, then one pass paints it (drying rim, soft blooms), so a class of a thousand draws like sixty.
// Your ties wear their animal on a white disc with a name pill below; each is a button that opens a small card. The
// faces push apart on screen so none overlap. Without WebGL2 the same pools are drawn once as an SVG.

type Splat = [x: number, y: number, r: number, delay: number, ar: number, ag: number, ab: number, dur: number];
type Face = { x: number; y: number; face: string; name: string; me: boolean; delay: number; tie: Tie | null };

const TURN = Math.PI * 2, MINE = [158, 26, 34];
const hash = (t: string) => [...t].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
const ease = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
const soft = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
/* amber → gold → olive → green → teal → blue → violet → plum, round the viewer; red is never on it */
const STOPS = [[234, 150, 62], [206, 170, 60], [132, 162, 78], [72, 152, 118], [48, 142, 162], [72, 108, 186], [118, 92, 176], [168, 98, 170], [234, 150, 62]];
const grad = (t: number) => { t = ((t % 1) + 1) % 1 * (STOPS.length - 1); const i = Math.floor(t), f = t - i; return STOPS[i].map((v, k) => v + (STOPS[i + 1][k] - v) * f); };
const absorb = (c: number[]) => c.map(v => -Math.log(Math.max(.02, v / 255)));

/** The pools, bridges and red runs as splats, the faces, and the crowds' tags with their ink, from the server's map. Pure. */
function inked(data: MapData) {
  const far = Math.max(1, ...data.dots.map(d => Math.hypot(d.x, d.y)));
  const tint = (x: number, y: number, j = 0) => { const d = Math.hypot(x, y) / far; return grad(Math.atan2(y, x) / TURN + .08 + j).map(v => v * (.86 + .18 * d)); };
  const inks = data.dots.map((d, i) => d.c < 0 ? MINE : tint(d.x, d.y, ((hash('j' + i) % 100) / 100 - .5) * .03));
  const delay = data.dots.map(d => .1 + Math.hypot(d.x, d.y) / far * 1.3);
  const splats: Splat[] = [];
  const add = (x: number, y: number, r: number, t: number, ink: number[], dur: number) => { const [ar, ag, ab] = absorb(ink); splats.push([x, y, r, t, ar, ag, ab, dur]); };
  data.dots.forEach((d, i) => add(d.x, d.y, d.c < 0 ? 17 : 15.5, delay[i] + .15, inks[i], 1.3));
  const run = (a: number, b: number, w: number, t: number, red: boolean) => {
    const A = data.dots[a], B = data.dots[b], n = Math.ceil(Math.hypot(B.x - A.x, B.y - A.y) / 4);
    for (let k = 1; k < n; k++) { const f = k / n, mid = 1 - Math.sin(f * Math.PI) * .45;
      add(A.x + (B.x - A.x) * f, A.y + (B.y - A.y) * f, w * mid, t + f * .4, red ? MINE : inks[a].map((v, c) => v + (inks[b][c] - v) * f), .9); }
  };
  data.bridges.forEach(b => run(b.a, b.b, 4 + Math.sqrt(b.n) * 1.6, Math.max(delay[b.a], delay[b.b]) + .5, false));
  if (data.you) data.ties.forEach((tie, i) => run(data.you!.dot, tie.dot, 5.5, 2.3 + i * .18, true));
  const faces: Face[] = [
    ...data.you ? [{ x: data.dots[data.you.dot].x, y: data.dots[data.you.dot].y, face: data.you.face, name: 'You', me: true, delay: delay[data.you.dot], tie: null }] : [],
    ...data.ties.map(tie => ({ x: data.dots[tie.dot].x, y: data.dots[tie.dot].y, face: tie.face, name: tie.name, me: false, delay: delay[tie.dot], tie })),
  ];
  const crowds = data.crowds.flatMap(c => c.name ? [{ name: c.name, lx: c.lx, ly: c.ly, size: data.dots.filter((_, i) => data.crowds[data.dots[i].c] === c).length, col: tint(c.lx, c.ly + 30).map(v => Math.round(v * .7)) }] : [])
    .sort((a, b) => b.size - a.size);
  return { splats, faces, crowds, inks };
}

const SPLAT_VS = `#version 300 es
in vec2 corner; in vec4 A; in vec4 B;
uniform vec3 uCam; uniform vec2 uView; uniform float uT;
out vec2 vD; out float vR; out vec3 vAbs; out float vK;
void main(){
  float t = (uT - A.w) / B.w, g = t <= 0. ? 0. : t >= 1. ? 1. : 1. - pow(2., -10. * t);
  float r = A.z * (.25 + .75 * g), size = r * 2.6;
  vD = corner * size; vR = r; vAbs = B.xyz; vK = g;
  vec2 s = (A.xy + vD - uCam.xy) * uCam.z / (uView * .5);
  gl_Position = g <= 0. ? vec4(2., 2., 0., 1.) : vec4(s.x, -s.y, 0., 1.);
}`;
const SPLAT_FS = `#version 300 es
precision highp float;
in vec2 vD; in float vR; in vec3 vAbs; in float vK; out vec4 o;
void main(){ float k = exp(-dot(vD, vD) / (vR * vR)) * vK; o = vec4(vAbs * k, k); }`;
const FULL_VS = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
const PAINT_FS = `#version 300 es
precision highp float;
uniform sampler2D uWash; uniform vec3 uCam; uniform vec2 uView; uniform vec2 uRes; uniform vec3 uPaper;
out vec4 o;
float h(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * n(p); p = p * 2.03 + 11.7; a *= .5; } return s; }
vec2 uvOf(vec2 w){ vec2 s = (w - uCam.xy) * uCam.z + uView * .5; return vec2(s.x / uView.x, 1. - s.y / uView.y); }
void main(){
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes * uView;
  vec2 w = (px - uView * .5) / uCam.z + uCam.xy;
  /* wet edges wander; pigment gathers at the drying rim and settles into soft blooms */
  vec4 W = texture(uWash, uvOf(w + 5. * (vec2(fbm(w * .045), fbm(w * .045 + 7.3)) - .5)));
  float F = W.a, e = F + (fbm(w * .06) - .5) * .16;
  float body = smoothstep(.42, .46, e), rim = body * (1. - smoothstep(.47, .7, e));
  float bloom = .3 + .45 * fbm(w * .05 + 3.1) * fbm(w * .12 - 1.7) * 1.6 + .16 * smoothstep(.9, 2.6, F);
  float dens = body * (bloom + rim * .75) * (.95 + n(w * 2.4) * .1) * 1.05;
  vec3 a = F > 0. ? W.rgb / F : vec3(0.);
  o = vec4(uPaper * exp(-a * dens), 1.);
}`;

/** The still picture: the same pools as soft circles, and the faces, for a browser without WebGL2. */
function StillMap({ data, mini }: { data: MapData; mini: boolean }) {
  const { faces, inks } = useMemo(() => inked(data), [data]);
  const xs = data.dots.map(d => d.x), ys = data.dots.map(d => d.y), pad = 40;
  const box = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + pad * 2, Math.max(...ys) - Math.min(...ys) + pad * 2];
  return <svg className="cm-still" viewBox={box.join(' ')} role="img" aria-label="Class map: each crowd a wash of colour; colours that run together know each other">
    {data.dots.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={d.c < 0 ? 13 : 11} fill={`rgb(${inks[i].map(Math.round).join(' ')})`} opacity=".55" />)}
    {!mini && faces.map(f => <g key={f.name + f.x}>
      <circle cx={f.x} cy={f.y} r={f.me ? 13 : 11} fill="rgb(253 252 250)" />
      <image href={f.face} x={f.x - (f.me ? 10 : 8.5)} y={f.y - (f.me ? 10 : 8.5)} width={f.me ? 20 : 17} height={f.me ? 20 : 17} />
      <text x={f.x} y={f.y + 24} textAnchor="middle" fontSize="9" fontWeight="700" fill={f.me ? 'rgb(158 26 34)' : 'rgb(43 26 22)'}>{f.name}</text>
    </g>)}
  </svg>;
}

/** The card a tie opens: their face and name, their crowd, what you said, and where to change it. */
function TieCard({ tie, close, at, onClose }: { tie: Tie; close: string | null; at: { x: number; y: number; left: boolean }; onClose: () => void }) {
  return <div className="cm-card" role="dialog" aria-label={tie.name} style={{ left: at.x, top: at.y, translate: at.left ? '-100% -50%' : '0 -50%' }} onPointerDown={e => e.stopPropagation()}>
    <div className="cm-card-hd">
      {/* eslint-disable-next-line @next/next/no-img-element -- animal icons from public/animals */}
      <img src={tie.face} alt="" /><h2>{tie.name}</h2>
      <button type="button" className="cm-x" aria-label="Close" onClick={onClose}>×</button>
    </div>
    <div className="cm-facts"><span>{tie.crowd ?? 'Everyone else'}</span><span className="cm-said">You said: {tie.level === 3 ? 'Close' : 'Hang out'}</span></div>
    {close && <Link className="kg-btn cm-go" href={close}>Change in Who’s close</Link>}
  </div>;
}

/**
 * The map. `mini` is the small still one on the results card: no faces, tags or moving. `close` is where "Change in Who's
 * close" goes, or null when the viewer cannot play it.
 */
export function ClassMap({ data, mini = false, close = null }: { data: MapData; mini?: boolean; close?: string | null }) {
  const wrap = useRef<HTMLDivElement>(null), glRef = useRef<HTMLCanvasElement>(null), topRef = useRef<HTMLCanvasElement>(null);
  const faceRefs = useRef<(HTMLElement | null)[]>([]);
  const [noGl, setNoGl] = useState(false);
  const [open, setOpen] = useState<{ i: number; x: number; y: number; left: boolean } | null>(null);
  const replay = useRef<() => void>(() => {});
  const spots = useRef<{ x: number; y: number }[]>([]);
  const ink = useMemo(() => inked(data), [data]);

  useEffect(() => {
    const box = wrap.current, cv = glRef.current, over = topRef.current;
    if (!box || !cv || !over) return;
    const gl = cv.getContext('webgl2', { antialias: false, premultipliedAlpha: false }), g = over.getContext('2d');
    if (!gl || !g || !gl.getExtension('EXT_color_buffer_float')) { setNoGl(true); return; }
    const { splats, faces, crowds } = ink;
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = (vs: string, fs: string) => { const p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); return p; };
    const SP = prog(SPLAT_VS, SPLAT_FS), PP = prog(FULL_VS, PAINT_FS);
    if (!gl.getProgramParameter(SP, gl.LINK_STATUS) || !gl.getProgramParameter(PP, gl.LINK_STATUS)) { setNoGl(true); return; }
    const Us = Object.fromEntries(['uCam', 'uView', 'uT'].map(k => [k, gl.getUniformLocation(SP, k)]));
    const Up = Object.fromEntries(['uWash', 'uCam', 'uView', 'uRes', 'uPaper'].map(k => [k, gl.getUniformLocation(PP, k)]));
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(SP, 'corner'); gl.enableVertexAttribArray(corner); gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(splats.flat()), gl.STATIC_DRAW);
    for (const [name, off] of [['A', 0], ['B', 16]] as const) { const l = gl.getAttribLocation(SP, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, off); gl.vertexAttribDivisor(l, 1); }
    const full = gl.createVertexArray(); gl.bindVertexArray(full);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(PP, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    const tex = gl.createTexture(), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);

    const still = mini || matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = 0, H = 0, dpr = 1, cam = { x: 0, y: 0, z: 1 }, t0 = performance.now(), dirty = true, frame = 0, washW = 1, washH = 1;
    // How wide each face is: read together when a face changes size, never between the writes that place them.
    let wide: number[] = [], stale = true;
    const size = () => {
      dpr = Math.min(2, devicePixelRatio || 1); W = box.clientWidth; H = box.clientHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); over.width = W * dpr; over.height = H * dpr;
      // The wash is soft: half size is enough.
      washW = Math.max(1, Math.round(W * .5)); washH = Math.max(1, Math.round(H * .5));
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, washW, washH, 0, gl.RGBA, gl.HALF_FLOAT, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const xs = data.dots.map(d => d.x), ys = data.dots.map(d => d.y), bw = Math.max(...xs) - Math.min(...xs) + 120, bh = Math.max(...ys) - Math.min(...ys) + 110;
      cam = { x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2, z: Math.min(2.2, W / bw, (H - (mini ? 0 : 70)) / bh) };
      stale = true; wake();
    };
    const sx = (x: number) => (x - cam.x) * cam.z + W / 2, sy = (y: number) => (y - cam.y) * cam.z + H / 2;
    const tag = (text: string, x: number, y: number, col: number[], a: number, taken: number[][]) => {
      if (a <= 0) return; const w = g.measureText(text).width + 16, hh = 22, b = [x - w / 2 - 3, y - hh / 2 - 3, x + w / 2 + 3, y + hh / 2 + 3];
      if (taken.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) return; taken.push(b);
      g.globalAlpha = a; g.fillStyle = 'rgba(253,252,250,.92)'; g.beginPath(); g.roundRect(x - w / 2, y - hh / 2, w, hh, 11); g.fill();
      g.fillStyle = `rgb(${col.join(',')})`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y + 1); g.globalAlpha = 1;
    };
    const draw = (now: number) => {
      const t = still ? 99 : (now - t0) / 1000;
      if (t < 6 || dirty) {
        dirty = false;
        gl.useProgram(SP); gl.uniform3f(Us.uCam, cam.x, cam.y, cam.z); gl.uniform2f(Us.uView, W, H); gl.uniform1f(Us.uT, t);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, washW, washH); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, splats.length);
        gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height);
        gl.useProgram(PP); gl.uniform3f(Up.uCam, cam.x, cam.y, cam.z); gl.uniform2f(Up.uView, W, H); gl.uniform2f(Up.uRes, cv.width, cv.height); gl.uniform3f(Up.uPaper, 252 / 255, 252 / 255, 250 / 255);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(Up.uWash, 0);
        gl.bindVertexArray(full); gl.drawArrays(gl.TRIANGLES, 0, 3);
        g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
        if (!mini) {
          // The faces: at their dots, pushed apart until none overlap; you stay put.
          const at = faces.map(f => ({ f, x: sx(f.x), y: sy(f.y) }));
          for (let it = 0; it < 24; it++) for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
            const A = at[i], B = at[j], dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 1;
            if (d >= 62) continue; const push = (62 - d) / 2, ux = dx / d, uy = dy / d;
            if (A.f.me) { B.x += ux * push * 2; B.y += uy * push * 2; } else if (B.f.me) { A.x -= ux * push * 2; A.y -= uy * push * 2; }
            else { A.x -= ux * push; A.y -= uy * push; B.x += ux * push; B.y += uy * push; }
          }
          const taken: number[][] = [];
          if (stale) { stale = false; wide = faceRefs.current.map(el => el?.offsetWidth ?? 0); }
          at.forEach(({ f, x, y }, i) => {
            const el = faceRefs.current[i]; if (!el) return;
            const k = ease((t - f.delay - .3) / .6), half = f.me ? 26 : 22;
            el.style.opacity = String(soft(k * 1.4)); el.style.transform = `translate(${x - wide[i] / 2}px, ${y - half}px) scale(${.6 + .4 * k})`;
            taken.push([x - 30, y - half - 3, x + 30, y + half + 22]);
          });
          spots.current = at.map(({ x, y }) => ({ x, y }));
          g.font = `680 ${Math.round(12.5 * Math.min(1.1, Math.max(.9, Math.sqrt(cam.z))))}px Archivo, system-ui, sans-serif`;
          for (const c of crowds) tag(c.name, sx(c.lx), Math.max(20, sy(c.ly)), c.col, soft((t - 1.4) / .6), taken);
        }
      }
      // A frame is asked for only while the pools are still spreading; after that the picture is still until something moves it.
      frame = t < 6 ? requestAnimationFrame(draw) : 0;
    };
    /** The picture has changed: draw it on the next frame, if one is not already on its way. */
    const wake = () => { dirty = true; if (!frame) frame = requestAnimationFrame(draw); };
    replay.current = () => { t0 = performance.now(); wake(); };
    // A face's own size changes with its name's font arriving: its width is read again on the next draw.
    const faced = new ResizeObserver(() => { stale = true; });
    if (!mini) for (const el of faceRefs.current) if (el) faced.observe(el);
    const seen = new ResizeObserver(size); seen.observe(box); size();

    // Move and zoom: drag, pinch, or the wheel. Moving closes a card.
    let drag: { x: number; y: number; cx: number; cy: number; z: number; d: number } | null = null; const pts = new Map<number, [number, number]>();
    const spread = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    const down = (e: PointerEvent) => { setOpen(null); cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, z: cam.z, d: pts.size === 2 ? spread() : 0 }; };
    const move = (e: PointerEvent) => { if (!drag || !pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2 && drag.d) cam.z = Math.min(8, Math.max(.15, drag.z * spread() / drag.d)); else { cam.x = drag.cx - (e.clientX - drag.x) / cam.z; cam.y = drag.cy - (e.clientY - drag.y) / cam.z; } wake(); };
    const up = (e: PointerEvent) => { pts.delete(e.pointerId); const [first] = [...pts.values()]; drag = first && drag ? { ...drag, x: first[0], y: first[1], cx: cam.x, cy: cam.y, z: cam.z, d: 0 } : null; };
    const wheel = (e: WheelEvent) => { e.preventDefault(); setOpen(null); const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, k = Math.exp(-e.deltaY * .0015);
      const wx = (mx - W / 2) / cam.z + cam.x, wy = (my - H / 2) / cam.z + cam.y; cam.z = Math.min(8, Math.max(.15, cam.z * k)); cam.x = wx - (mx - W / 2) / cam.z; cam.y = wy - (my - H / 2) / cam.z; wake(); };
    if (!mini) { cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('wheel', wheel, { passive: false }); }
    return () => {
      cancelAnimationFrame(frame); seen.disconnect(); faced.disconnect();
      cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); cv.removeEventListener('wheel', wheel);
    };
  }, [ink, mini, data.dots]);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, [open]);

  if (!data.dots.length) return <div className="cm cm-empty"><p>Nobody is placed in the club yet.</p></div>;
  const toggle = (i: number) => {
    if (open?.i === i) { setOpen(null); return; }
    const me = spots.current[0], at = spots.current[i], W = wrap.current?.clientWidth ?? 0;
    if (!at) return;
    // The card opens on the side away from you, so it never covers the middle.
    const left = data.you ? at.x < (me?.x ?? 0) : at.x > W / 2;
    setOpen({ i, x: left ? at.x - 34 : at.x + 34, y: at.y, left });
  };
  const openTie = open ? ink.faces[open.i]?.tie : null;
  return <div ref={wrap} className={`cm${mini ? ' cm-mini' : ''}`}>
    {noGl ? <StillMap data={data} mini={mini} /> : <>
      <canvas ref={glRef} className="cm-gl" aria-label="Class map: each crowd a wash of colour; colours that run together know each other" role="img" />
      <canvas ref={topRef} className="cm-top" aria-hidden="true" />
      {!mini && ink.faces.map((f, i) => f.me
        ? <div key="you" ref={el => { faceRefs.current[i] = el; }} className="cm-who cm-me">
          {/* eslint-disable-next-line @next/next/no-img-element -- animal icons from public/animals */}
          <span className="cm-disc"><img src={f.face} alt="" /></span><span className="cm-nm">You</span></div>
        : <button key={f.name + i} type="button" ref={el => { faceRefs.current[i] = el; }} className="cm-who" aria-expanded={open?.i === i} aria-label={`${f.name}: what you said`}
          onClick={() => toggle(i)}>
          {/* eslint-disable-next-line @next/next/no-img-element -- animal icons from public/animals */}
          <span className="cm-disc"><img src={f.face} alt="" /></span><span className="cm-nm">{f.name}</span></button>)}
    </>}
    {open && openTie && <TieCard tie={openTie} close={close} at={open} onClose={() => setOpen(null)} />}
    {!mini && <div className="kg-map-low">
      <span className="kg-chip kg-key"><i />Colours that run together know each other</span>
      <span className="kg-chip kg-mine">Map {data.map}%</span>
      {!noGl && <button type="button" className="kg-chip" onClick={() => replay.current()}>Replay</button>}
    </div>}
  </div>;
}
