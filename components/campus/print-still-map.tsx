'use client';

import { useEffect, useRef } from 'react';
import type { Map as GlMap, Marker, StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import './print-still-map.css';
import { GLYPHS, OMT, paints, printLayers, swatches } from '@/lib/campus/print-map';

// Where a place is, printed in the campus map's Print look (lib/campus/print-map.ts), with the place as a postage stamp
// in the hot ink on the spot. A still picture: no dragging or zooming. The deal page and a plan's Details use it.
export function PrintStillMap({ at, venue, title, className = 'dl-map' }: { at: [number, number]; venue: string; title: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let gone = false, made: GlMap | null = null;
    import('maplibre-gl').then(mod => {
      const host = box.current;
      if (gone || !host) return;
      const gl = ((mod as { default?: unknown }).default ?? mod) as { Map: typeof GlMap; Marker: typeof Marker };
      const inks = paints(host), art = swatches(inks), [lat, lon] = at;
      const style = { version: 8, glyphs: GLYPHS, sources: { omt: OMT }, layers: printLayers(inks) } as unknown as StyleSpecification;
      const map = made = new gl.Map({ container: host, style, center: [lon, lat], zoom: 16.2, interactive: false, attributionControl: false, canvasContextAttributes: { antialias: true } });
      map.on('styleimagemissing', (event: { id: string }) => { const swatch = art[event.id]; if (swatch && !map.hasImage(event.id)) map.addImage(event.id, swatch, { pixelRatio: 3 }); });
      const stamp = document.createElement('div');
      stamp.className = 'dl-stamp dl-pin';
      stamp.innerHTML = '<span><b></b></span>';
      stamp.querySelector('b')!.textContent = venue;
      new gl.Marker({ element: stamp, anchor: 'bottom' }).setLngLat([lon, lat]).addTo(map);
    // A browser that cannot draw the map (no WebGL) keeps the empty sheet; the page around it is unharmed.
    }).catch(() => {});
    // Drawn again whenever its box changes size: in a panel sliding in, the box is measured before it has settled.
    const sized = typeof ResizeObserver === 'function' ? new ResizeObserver(() => made?.resize()) : null;
    if (box.current) sized?.observe(box.current);
    return () => { gone = true; sized?.disconnect(); made?.remove(); };
  }, [at, venue]);
  return <div className={`${className} dl-sheet`} ref={box} role="img" aria-label={`Map of ${title}`} />;
}
