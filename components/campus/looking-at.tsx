'use client';

import { useEffect } from 'react';
import { AT_COOKIE } from '@/lib/campus/schools';

/**
 * Leaves word of the campus on screen, so the pages that are not a campus's own (Ink, the groups, the front door) lead
 * back to it and not to the person's own campus. A person looking at New York stays in New York. Kept for a month, so
 * the front door can send a signed-in person on in one load (proxy.ts). Draws nothing.
 */
export function LookingAt({ slug }: { slug: string }) {
  useEffect(() => { document.cookie = `${AT_COOKIE}=${encodeURIComponent(slug)}; path=/; max-age=2592000; samesite=lax`; }, [slug]);
  return null;
}
