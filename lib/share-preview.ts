import type { Metadata } from 'next';

// What any link to Loopd shows when it is pasted into WhatsApp, Messages or Slack: a title, a line and a picture.
// The picture is drawn by app/og/route.tsx from the same two strings, unless the page has a photo of its own
// (a 1200x630 JPEG or PNG under 300 KB: WhatsApp shows no WebP and nothing bigger).

/** The drawn card: the title large, the line under it. Kept short so the address stays short. */
export function cardImage(title: string, line?: string | null) {
  const q = new URLSearchParams({ t: title.slice(0, 90) });
  if (line) q.set('s', line.slice(0, 120));
  return { url: `/og?${q}`, width: 1200, height: 630, alt: title };
}

/** The preview fields of a page's metadata: Open Graph for WhatsApp and Messages, the large Twitter card for the rest. */
export function sharePreview(title: string, description: string, photo?: string | null): Pick<Metadata, 'openGraph' | 'twitter'> {
  const images = [photo ? { url: photo, width: 1200, height: 630, alt: title } : cardImage(title, description)];
  return {
    openGraph: { title, description, images, siteName: 'Loopd', type: 'website' },
    twitter: { card: 'summary_large_image', title, description, images },
  };
}
