import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { CampusScreen } from '@/components/campus/screen';
import { findCampus, type Campus } from '@/lib/campus/listings';
import { addHandListing } from '@/lib/campus/manage';
import { campusScreen, type ScreenViewer } from '@/lib/campus/screen';
import { starredAt, toggleStar } from '@/lib/campus/star';

// The admin's one starred plan (supabase/migrations/20261214100000_campus_star.sql, public/demo/mockups-find-deals.html).
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('./on-you', () => ({ OnYou: () => null, startOnYou: () => {} }));
vi.mock('next/navigation', async original => ({ ...(await original<typeof import('next/navigation')>()), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), useParams: () => ({}), usePathname: () => '/c/cornell' }));

let t: TestDb, cornell: Campus;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); cornell = (await findCampus(t.db, 'cornell'))!; });
afterEach(() => { cleanup(); });

const soon = (hours: number) => new Date(Date.now() + hours * 3600000).toISOString();
const event = async (title: string, hours: number) => (await addHandListing(t.db, { campusId: cornell.id, title, startsAt: soon(hours) })).id;
const titles = () => screen.getAllByRole('article').map(card => within(card).getByRole('heading', { level: 3 }).textContent);
const show = async (viewer: ScreenViewer | null) => render(<CampusScreen screen={await campusScreen(t.db, cornell, viewer, { photos: async () => ({}) })} signInHref="/sign-in" />);

describe('the starred plan', () => {
  it('goes first in the week with a star, and moves when another is starred', async () => {
    await event('Pickup basketball', 2); await event('Lunch talk', 4); const late = await event('Innovation Wrap Up', 30);
    await show(null);
    expect(titles()[0]).toBe('Pickup basketball');
    expect(screen.queryByRole('img', { name: 'Starred' })).toBeNull();
    cleanup();

    expect(await toggleStar(t.db, cornell.id, late)).toBe(true);
    await show(null);
    expect(titles()[0]).toBe('Innovation Wrap Up');
    expect(within(screen.getAllByRole('article')[0]).getByRole('img', { name: 'Starred' })).toBeTruthy();
    expect(screen.getAllByRole('img', { name: 'Starred' })).toHaveLength(1);
  });

  it('is one per campus: starring another takes it off the first, starring it again takes it off', async () => {
    const a = await event('A', 2), b = await event('B', 3);
    await toggleStar(t.db, cornell.id, a);
    await toggleStar(t.db, cornell.id, b);
    expect(await starredAt(t.db, cornell.id)).toBe(b);
    expect(await toggleStar(t.db, cornell.id, b)).toBe(false);
    expect(await starredAt(t.db, cornell.id)).toBeNull();
  });

  it('offers Star in the details to the admin alone', async () => {
    await event('Pickup basketball', 2);
    const me = await makePerson(t.db, 'Ana Lopez');
    await show({ personId: me.id, admin: false });
    screen.getByRole('button', { name: 'Details' }).click();
    expect(await screen.findByText('No end time given')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Star' })).toBeNull();
    cleanup();
    await show({ personId: me.id, admin: true });
    screen.getByRole('button', { name: 'Details' }).click();
    expect(await screen.findByRole('button', { name: 'Star' })).toBeTruthy();
  });
});
