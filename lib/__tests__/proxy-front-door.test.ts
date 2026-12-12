// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, type NextFetchEvent } from 'next/server';

// The front door sends a signed-in person on to the campus they were last looking at before any page is sent: one load,
// not the door first and the campus after it.
const who = { userId: null as string | null };
vi.mock('@clerk/nextjs/server', () => ({
  clerkClient: async () => ({}),
  clerkMiddleware: (handler: (auth: () => Promise<{ userId: string | null }>) => Promise<Response | void>) => async () => await handler(async () => who) ?? new Response(null, { status: 200 }),
}));

const open = async (cookie?: string, address = '/') => {
  const { proxy } = await import('@/proxy');
  return await proxy(new NextRequest(`http://localhost:3000${address}`, { headers: cookie ? { cookie } : {} }), {} as NextFetchEvent) as Response;
};

describe('the front door, for someone signed in', () => {
  beforeEach(() => { vi.stubEnv('LOOP_AUTH_PROVIDER', 'clerk'); vi.stubEnv('NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'pk_test'); vi.stubEnv('CLERK_SECRET_KEY', 'sk_test'); vi.stubEnv('LOOP_FRONT', ''); });
  afterEach(() => { vi.unstubAllEnvs(); who.userId = null; });

  it('goes straight to the campus they were last looking at', async () => {
    who.userId = 'user_1';
    const answer = await open('loop-at=cornell-tech');
    expect(answer.status).toBe(307);
    expect(answer.headers.get('location')).toBe('http://localhost:3000/c/cornell-tech');
  });
  it('is left to the page with no word of a campus, or a word that is not a campus address', async () => {
    who.userId = 'user_1';
    expect((await open()).status).toBe(200);
    expect((await open('loop-at=..%2Fgroups')).status).toBe(200);
  });
  it('is left to the page when a campus page sent them back to the door', async () => {
    who.userId = 'user_1';
    const answer = await open('loop-at=cornell-tech', '/?door');
    expect(answer.status).toBe(200);
    // The campus is forgotten, so the next visit to the door is not sent on to it either.
    expect(answer.headers.get('set-cookie')).toMatch(/^loop-at=;/);
  });
  it('shows the door to someone signed out, whatever campus they looked at', async () => {
    expect((await open('loop-at=cornell-tech')).status).toBe(200);
  });
});
