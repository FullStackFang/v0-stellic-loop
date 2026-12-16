import type { ReactNode } from 'react';

/**
 * The organizer tools' pictures: the A1 Paper set of public/demo/mockups-organizer-icons.html, shapes copied as drawn.
 * Each is a paper object on its tool's tinted tile, lines in --ln, one part in --stub, one filled with --acc, under the
 * print grain. Styles in app/groups/tool-icons.css. Paths are inline (no shared ids), so any number can share a page.
 */
export type ToolPicture = 'count' | 'when' | 'vote' | 'sign' | 'out' | 'door' | 'chat' | 'dues' | 'book' | 'chip' | 'new';

const line = { fill: 'none', stroke: 'var(--ln)', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

// The headcount stays the ticket: a seat is a ticket. Face and stub take a fill, the outline goes over them, then the person and the tick.
const TICKET = (
  <>
    <path d="M3.5 5h10.9a1.6 1.6 0 0 0 1.6 1.6v10.8a1.6 1.6 0 0 0-1.6 1.6H3.5A1.5 1.5 0 0 1 2 17.5v-11A1.5 1.5 0 0 1 3.5 5z" fill="var(--face)" />
    <path d="M16 6.6A1.6 1.6 0 0 0 17.6 5h2.9A1.5 1.5 0 0 1 22 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-2.9a1.6 1.6 0 0 0-1.6-1.6z" fill="var(--stub)" />
    <path data-ticket d="M3.5 5h10.9a1.6 1.6 0 0 0 3.2 0h2.9A1.5 1.5 0 0 1 22 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-2.9a1.6 1.6 0 0 0-3.2 0H3.5A1.5 1.5 0 0 1 2 17.5v-11A1.5 1.5 0 0 1 3.5 5z M16 8.6v6.8" {...line} />
    <g stroke="var(--ln)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="10" r="2.4" fill="var(--acc)" /><path d="M5.2 16.4c.5-2.3 1.9-3.5 3.8-3.5s3.3 1.2 3.8 3.5z" fill="var(--acc)" /></g>
    <path d="m17.7 12.1 1.1 1.1 2.1-2.4" {...line} stroke="var(--sl)" />
  </>
);

const OBJECTS: Record<Exclude<ToolPicture, 'count'>, ReactNode> = {
  when: <><rect x="3.5" y="5.5" width="17" height="15" rx="2" fill="var(--face)" /><path d="M5.5 5.5h13a2 2 0 0 1 2 2v2h-17v-2a2 2 0 0 1 2-2z" fill="var(--stub)" /><path d="M8 3.6v3.6M16 3.6v3.6" /><g strokeWidth={1.1}><rect x="6" y="11.7" width="3.4" height="3" rx=".8" fill="var(--acc)" /><rect x="10.3" y="11.7" width="3.4" height="3" rx=".8" fill="var(--acc)" /><rect x="14.6" y="11.7" width="3.4" height="3" rx=".8" /><rect x="6" y="15.6" width="3.4" height="3" rx=".8" /><rect x="10.3" y="15.6" width="3.4" height="3" rx=".8" fill="var(--acc)" /><rect x="14.6" y="15.6" width="3.4" height="3" rx=".8" /></g></>,
  vote: <><rect x="7.5" y="3.2" width="9" height="11.5" rx="1.2" fill="var(--face)" /><circle cx="10" cy="7" r="1.15" fill="var(--acc)" strokeWidth={1.1} /><circle cx="10" cy="10.4" r="1.15" strokeWidth={1.1} /><path d="M12.4 7h2.3M12.4 10.4h1.5" strokeWidth={1.2} /><path d="M4 13h16v6.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5z" fill="var(--stub)" /><path d="M2.8 13h18.4M10 16.6h4" /></>,
  sign: <><path d="M6 3h8.5L19 7.5v12a1.5 1.5 0 0 1-1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 6 3z" fill="var(--face)" /><path d="M14.5 3v3A1.5 1.5 0 0 0 16 7.5h3" fill="var(--acc)" /><path d="M7.5 9.6h4.5M7.5 12.3h6.5" strokeWidth={1.2} /><path d="M7.3 17.2c.9-2.3 1.8-3 2.3-2s-.5 2.8.4 2.7 1.2-2.4 2-2.2.3 1.4 1 1.4" strokeWidth={1.3} /><circle cx="16.6" cy="17.4" r="2.9" fill="var(--stub)" /><path d="m15.4 17.4.8.8 1.6-1.7" stroke="var(--face)" strokeWidth={1.2} /></>,
  out: <><rect x="2.5" y="6" width="19" height="13" rx="1.6" fill="var(--face)" /><rect x="15.4" y="8.4" width="3.8" height="4.4" rx=".5" fill="var(--stub)" strokeWidth={1.2} /><circle cx="12.6" cy="10.6" r="2.2" fill="var(--acc)" strokeWidth={1.1} /><path d="M14.3 9.7c.9-.6 1.8-.6 2.7 0s1.8.6 2.7 0M14.3 11.5c.9-.6 1.8-.6 2.7 0s1.8.6 2.7 0" strokeWidth={1} /><path d="M5.4 14.2h6M5.4 16.6h8.6" strokeWidth={1.2} /></>,
  door: <><path d="M9 2.4l1.6 6M15 2.4l-1.6 6" stroke="var(--stub)" strokeWidth={2.2} /><rect x="5.5" y="8.2" width="13" height="13" rx="2" fill="var(--face)" /><path d="M10.4 10.8h3.2" strokeWidth={1.2} /><rect x="8" y="13.2" width="8" height="2.4" rx="1.2" fill="var(--acc)" strokeWidth={1.1} /><path d="M8.4 18.2h4" strokeWidth={1.2} /><circle cx="16.2" cy="18.4" r="2.5" fill="var(--stub)" /><path d="m15.1 18.4.7.7 1.5-1.6" stroke="var(--face)" strokeWidth={1.2} /></>,
  chat: <><path d="M5 4.5h14a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2h-7l-4 3.5V17H5a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2z" fill="var(--face)" /><path d="m11.5 6.6 1.2 3 3 1.2-3 1.2-1.2 3-1.2-3-3-1.2 3-1.2z" fill="var(--stub)" strokeWidth={1.1} /><circle cx="17" cy="7.6" r="1.1" fill="var(--acc)" strokeWidth={1} /></>,
  dues: <><rect x="2.5" y="5.5" width="17" height="10.5" rx="1.6" fill="var(--face)" /><circle cx="11" cy="10.75" r="2.6" fill="var(--acc)" strokeWidth={1.2} /><path d="M5.2 8.2v.01M16.8 13.3v.01" strokeWidth={1.8} /><circle cx="17.6" cy="16.6" r="3.9" fill="var(--stub)" /><circle cx="17.6" cy="16.6" r="2.2" stroke="var(--face)" strokeWidth={1.1} /></>,
  book: <><path d="M3 6.5 8.5 4.5l7 2 5.5-2v13l-5.5 2-7-2L3 19.5z" fill="var(--face)" /><path d="M8.5 4.5l7 2v13l-7-2z" fill="var(--acc)" strokeWidth={1.2} /><path d="M12 6.8a3.2 3.2 0 0 1 3.2 3.2c0 2.4-3.2 5.4-3.2 5.4s-3.2-3-3.2-5.4A3.2 3.2 0 0 1 12 6.8z" fill="var(--stub)" /><circle cx="12" cy="10" r="1.05" fill="var(--face)" stroke="none" /></>,
  chip: <><path d="M7 8.2h10v10.3a2.5 2.5 0 0 1-2.5 2.5h-5A2.5 2.5 0 0 1 7 18.5z" fill="var(--face)" /><path d="M7.8 14h8.4v4.5a1.8 1.8 0 0 1-1.8 1.8H9.6a1.8 1.8 0 0 1-1.8-1.8z" fill="var(--acc)" stroke="none" /><rect x="6" y="5.6" width="12" height="2.8" rx="1" fill="var(--stub)" /><path d="M10.6 7h2.8" stroke="var(--face)" strokeWidth={1.1} /><circle cx="12" cy="2.6" r="1.5" fill="var(--stub)" strokeWidth={1.1} /></>,
  new: <><rect x="4" y="5" width="16" height="14" rx="2" fill="var(--face)" /><circle cx="12" cy="12" r="3.8" fill="var(--stub)" /><path d="M12 10.2v3.6M10.2 12h3.6" stroke="var(--face)" /></>,
};

export function ToolIcon({ tool, size = 'card', className }: { tool: ToolPicture; size?: 'key' | 'card' | 'small'; className?: string }) {
  // The headcount is the full ticket at every size; the key tool in b6 draws the same ticket, only larger.
  const picture = tool === 'count' ? TICKET : <g {...line}>{OBJECTS[tool]}</g>;
  return (
    <span className={`ti ti-${tool}${className ? ` ${className}` : ''}`} data-size={size} aria-hidden="true">
      <svg viewBox="0 0 24 24"><g transform="rotate(-5 12 12)">{picture}</g></svg>
    </span>
  );
}
