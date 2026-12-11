// @vitest-environment node
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const state = vi.hoisted(() => ({ viewer: null as null | { personId: string; admin: boolean }, ready: false }));
vi.mock('@/lib/db', () => ({ db: () => ({}) }));
vi.mock('@/lib/campus/session', () => ({ campusViewer: async () => state.viewer, signInHref: (back: string) => `/sign-in?redirect_url=${encodeURIComponent(back)}` }));
vi.mock('@/lib/campus/listings', () => ({ listCampuses: async () => [{ id: 'c', slug: 'cornell', name: 'Cornell', tz: 'America/New_York', domains: ['cornell.edu'] }] }));
vi.mock('@/lib/people/contacts', async original => ({ ...(await original<typeof import('@/lib/people/contacts')>()), peopleReady: async () => state.ready }));
vi.mock('../../site-bar', () => ({ siteBar: async () => ({ bar: null, foot: null }) }));
vi.mock('./directory.css', () => ({}));
vi.mock('./tie-map.css', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); }, notFound: () => { throw new Error('NOT FOUND'); } }));

beforeEach(() => { state.viewer = null; state.ready = false; });

const page = async (query: Record<string, string> = {}) => renderToStaticMarkup(await (await import('./page')).default({ searchParams: Promise.resolve(query) }));
const went = async (run: Promise<unknown>) => run.then(() => '', (error: Error) => error.message);

it('sends a signed-out visitor to sign in, and back here after', async () => {
  expect(await went(page())).toBe(`REDIRECT /sign-in?redirect_url=${encodeURIComponent('/c/admin/directory')}`);
});

it('is no page at all for anyone but the admin', async () => {
  state.viewer = { personId: 'p1', admin: false };
  expect(await went(page())).toBe('NOT FOUND');
  expect(await went(page({ tab: 'research' }))).toBe('NOT FOUND');
});

it('tells the admin what to run when the people graph is not set up, on every tab', async () => {
  state.viewer = { personId: 'p1', admin: true };
  for (const tab of ['people', 'map', 'guess', 'groups', 'door', 'research']) {
    const html = await page({ tab });
    expect(html).toContain('Not set up yet: run migration 20261211100000_people_graph.sql');
    expect(html).toContain('Only you see this.');
  }
});
