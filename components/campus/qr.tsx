'use client';

import { useEffect, useState } from 'react';

/** A QR code for the text, drawn in the browser by the qrcode library; empty until it is made. The library is fetched only when a code is first shown. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const [svg, setSvg] = useState<{ text: string; svg: string } | null>(null);
  useEffect(() => { let live = true; import('@/lib/qr').then(({ qrSvg }) => qrSvg(text)).then(made => { if (live) setSvg({ text, svg: made }); }, () => {}); return () => { live = false; }; }, [text]);
  // The SVG is the library's own output for our own link: no outside text reaches it.
  return <span className="cs-qr" role="img" aria-label={label} dangerouslySetInnerHTML={svg?.text === text ? { __html: svg.svg } : undefined} />;
}
