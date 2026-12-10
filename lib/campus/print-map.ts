// The Print look for MapLibre maps (public/demo/mockups-map-print.html): a two-ink poster on paper. The ink colour draws
// the sheet and the school's colour is the second ink, printed a little off register under every building. Streets are
// OpenStreetMap data from OpenFreeMap tiles, which need no key. Used by "Near you" (components/campus/near.tsx) and the
// deal page's map (components/campus/print-map.tsx). Browser only: the inks are read from the page's own colours.

export type Point = [number, number];
export type Inks = ReturnType<typeof paints>;
export type Swatch = { width: number; height: number; data: Uint8ClampedArray };

/** How far off register the second ink sits, in pixels. */
export const REST: Point = [2.5, 2.5];
export const GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
export const OMT = { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } as const;

/** MapLibre reads RGB only. The two inks are the page's own colours, so a school's colours reprint the map; the paper is always paper. */
export function paints(host: HTMLElement) {
  const probe = host.appendChild(document.createElement('i')), ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = (css: string) => {
    probe.style.color = css;
    if (!ctx) return 'rgb(128,128,128)';
    ctx.fillStyle = getComputedStyle(probe).color; ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return `rgb(${r},${g},${b})`;
  };
  const out = { ink: rgb('var(--cs-ink)'), second: rgb('color-mix(in oklab, var(--cs-field) 60%, var(--cs-field-shadow))'), paper: '#f0e8d4', road: '#fbf7ec', roof: '#f5eedc', water: '#3f86de' };
  probe.remove();
  return out;
}
/** The small repeating swatches the print fills parks and water with: a halftone of the second ink, and blue waves. */
export function swatches(c: Inks): Record<string, Swatch | null> {
  const make = (size: number, draw: (pen: CanvasRenderingContext2D) => void) => {
    const k = 3, sheet = document.createElement('canvas'); sheet.width = sheet.height = size * k;
    const pen = sheet.getContext('2d');
    if (!pen) return null;
    pen.scale(k, k); draw(pen);
    const made = pen.getImageData(0, 0, size * k, size * k);
    return { width: made.width, height: made.height, data: made.data };
  };
  return { dots: make(8, pen => { pen.fillStyle = c.second; for (const [x, y] of [[2, 2], [6, 6]]) { pen.beginPath(); pen.arc(x, y, 1.55, 0, 7); pen.fill(); } }),
    waves: make(12, pen => { pen.strokeStyle = c.water; pen.lineWidth = 1.2; for (const y of [3, 9]) { pen.beginPath(); pen.moveTo(-1, y); pen.bezierCurveTo(2, y - 2.2, 4, y - 2.2, 6, y); pen.bezierCurveTo(8, y + 2.2, 10, y + 2.2, 13, y); pen.stroke(); } }) };
}

/** Lettering in the print's one face: bold, upper case, spaced. */
export const lettering = (size: number, space: number, more: object = {}) => ({ 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': size, 'text-transform': 'uppercase', 'text-letter-spacing': space, ...more });
export const inked = (c: Inks, halo = 1.6) => ({ 'text-color': c.ink, 'text-halo-color': c.paper, 'text-halo-width': halo });

/** The printed town, bottom to top: paper, parks and water, roads, buildings with the second ink under them, names. Needs source `omt`. */
export function printLayers(c: Inks) {
  const MINOR = ['minor'], MAJOR = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'];
  const wide = (px: number) => ['interpolate', ['exponential', 2], ['zoom'], 13, px / 8, 16, px, 19, px * 8];
  // Only one zoom curve may sit in an expression, so the road's class is chosen inside each stop.
  const wide2 = (minor: number, major: number) => ['interpolate', ['exponential', 2], ['zoom'], 13, ['match', ['get', 'class'], MINOR, minor / 8, major / 8], 16, ['match', ['get', 'class'], MINOR, minor, major], 19, ['match', ['get', 'class'], MINOR, minor * 8, major * 8]];
  const omt = (id: string, kind: string, layer: string, paint: object, more: object = {}) => ({ id, type: kind, source: 'omt', 'source-layer': layer, paint, ...more });
  const road = (id: string, classes: string[], paint: object, more: object = {}) => omt(id, 'line', 'transportation', paint,
    { filter: ['all', ['==', ['geometry-type'], 'LineString'], ['match', ['get', 'class'], classes, true, false]], layout: { 'line-cap': 'round', 'line-join': 'round' }, ...more });
  return [{ id: 'ground', type: 'background', paint: { 'background-color': c.paper } },
    omt('green', 'fill', 'landcover', { 'fill-pattern': 'dots' }), omt('park', 'fill', 'park', { 'fill-pattern': 'dots' }), omt('park-edge', 'line', 'park', { 'line-color': c.ink, 'line-width': .8, 'line-dasharray': [1, 3], 'line-opacity': .6 }),
    omt('water', 'fill', 'water', { 'fill-pattern': 'waves' }), omt('water-edge', 'line', 'water', { 'line-color': c.water, 'line-width': 1.5 }), omt('stream', 'line', 'waterway', { 'line-color': c.water, 'line-width': wide(4) }),
    road('path', ['path', 'track'], { 'line-color': c.ink, 'line-width': .9, 'line-dasharray': [2, 3], 'line-opacity': .7 }, { minzoom: 16 }),
    road('edge', [...MINOR, ...MAJOR], { 'line-color': c.ink, 'line-width': ['match', ['get', 'class'], MINOR, .9, 1.4], 'line-opacity': .75, 'line-gap-width': wide2(8, 14) }),
    road('minor', MINOR, { 'line-color': c.road, 'line-width': wide(8) }), road('major', MAJOR, { 'line-color': c.road, 'line-width': wide(14) }),
    road('centre', MAJOR, { 'line-color': c.ink, 'line-width': .8, 'line-dasharray': [5, 5], 'line-opacity': .35 }, { minzoom: 16.5 }),
    // The second ink, printed a little off register under every building.
    omt('off', 'fill', 'building', { 'fill-color': c.second, 'fill-opacity': .75, 'fill-translate': REST, 'fill-translate-anchor': 'viewport' }),
    omt('roofs', 'fill', 'building', { 'fill-color': c.roof }), omt('roof-line', 'line', 'building', { 'line-color': c.ink, 'line-width': 1, 'line-opacity': .6 }, { layout: { 'line-join': 'miter' } }),
    omt('streets', 'symbol', 'transportation_name', inked(c), { minzoom: 15, filter: ['match', ['get', 'class'], ['path', 'track', 'service'], false, true], layout: lettering(10, .14, { 'symbol-placement': 'line', 'symbol-spacing': 340 }) }),
    omt('places', 'symbol', 'poi', inked(c), { minzoom: 16, filter: ['all', ['<=', ['get', 'rank'], 4], ['match', ['get', 'class'], ['bus', 'railway'], false, true]], layout: lettering(9.5, .1, { 'text-max-width': 7, 'text-padding': 18 }) })];
}
