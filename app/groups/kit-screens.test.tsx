import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { recipe } from '@/lib/kit/recipes';
import { DEFAULT_COLOURS } from '@/components/kit/card';
import type { Post } from '@/lib/kit/kit';
import type { BrandKit, Kit } from '@/lib/kit/store';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
const actions = { previewPosts: vi.fn(), makeKit: vi.fn(async () => ({ ok: true, id: 'kit-1' })), bringIn: vi.fn(), editPost: vi.fn(async () => ({ ok: true, state: 'draft' })), markAs: vi.fn(async () => ({ ok: true, state: 'ready' })) };
vi.mock('@/app/groups/kit-actions', () => actions);
vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
// jsdom lays nothing out: a card's text has no boxes to measure.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Object.defineProperty(document, 'fonts', { value: { ready: Promise.resolve() }, configurable: true });
const { KitStart } = await import('@/app/groups/kit-start');
const { KitBoard } = await import('@/app/groups/kit-board');

const scope = { orgId: 'o', loopId: 'l' };
const brand: BrandKit = { name: 'Consulting Club', sub: 'at Cornell', ...DEFAULT_COLOURS, picture: null, voice: 'Plain, confident, no hype', avoid: ['excited'], saved: true };
const drafts = recipe('speaker', { group: 'Consulting Club', title: 'Is consulting your next chapter?', day: '2026-11-19', time: '7:00 PM', zone: 'ET', place: null, link: 'https://example.org/e/abc', speaker: 'A Speaker', feedback: null });
const posts: Post[] = drafts.filter(post => !post.optional).map((post, position) => ({ id: `p${position}`, position, title: post.title, postDay: post.postDay, postTime: post.postTime, layout: post.layout, lines: post.lines, bySize: {}, sizes: post.sizes, channels: post.channels, captions: post.captions, state: post.state, needs: post.needs }));
const kit: Kit = { id: 'kit-1', title: 'Is consulting your next chapter?', kind: 'speaker', posts, brand };

// openspec tool-nat: "Campaign kit job", "The board and post states", "The whole kit at once", "Copy checks from the brand kit".
describe('the Campaign kit screens', () => {
  it('asks what it is for beside earlier kits, then which posts, with optional posts off, and makes the kit', async () => {
    actions.previewPosts.mockResolvedValue({ ok: true, posts: drafts.map(({ key, title, postDay, postTime, optional, state }) => ({ key, title, postDay, postTime, optional, state })) });
    render(<KitStart scope={scope} base="/groups/ecc" brand={brand} events={[{ id: 'e1', title: 'Is consulting your next chapter?', month: 'Nov', dayOfMonth: '19', line: 'Thu 7:00 PM · Online' }]}
      kits={[{ id: 'k0', title: 'Recruitment', kind: 'imported', posts: 3, room: 0, ready: 3, posted: 3, createdAt: '2026-10-01' }]} />);
    expect(screen.getByRole('radio', { name: /Is consulting your next chapter/ })).toBeChecked();
    expect(screen.getByRole('link', { name: /Recruitment.*Posted/ })).toHaveAttribute('href', '/groups/ecc/tools/kit?kit=k0');
    fireEvent.click(screen.getByRole('button', { name: 'It has a speaker' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Next/ })); });
    expect(actions.previewPosts).toHaveBeenCalledWith(expect.objectContaining({ kind: 'speaker', eventId: 'e1' }));
    expect(await screen.findByRole('heading', { name: 'Which posts go in the kit?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^7 days/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /^Sold out/ })).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByRole('button', { name: /^7 days/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Thank you/ }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Make the kit · 10 posts/ })); });
    expect(actions.makeKit).toHaveBeenCalledWith(expect.objectContaining({ off: ['d7', 'on:thanks'] }));
    expect(push).toHaveBeenCalledWith('/groups/ecc/tools/kit?kit=kit-1');
  });

  it('shows every post, follows a typed line on the card, warns on copy, and marks Ready by a press', async () => {
    render(<KitBoard scope={scope} base="/groups/ecc" kit={kit} />);
    expect(screen.getAllByRole('button', { name: /Draft$|Asset$/ }).length).toBeGreaterThanOrEqual(posts.length);
    fireEvent.click(screen.getByRole('button', { name: /^Announcement/ }));
    expect(screen.getByRole('group', { name: 'Size' }).querySelectorAll('button')).toHaveLength(4);
    fireEvent.change(screen.getByLabelText('Headline'), { target: { value: 'A NEW HEADLINE' } });
    expect(screen.getAllByText('A NEW HEADLINE').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'PNG' })).toHaveAttribute('href', '/api/kit/post/p1?size=1080x1080');
    fireEvent.change(screen.getByLabelText('LinkedIn caption'), { target: { value: 'We are excited to host her.' } });
    expect(screen.getByText('Copy check: "excited" reads as hype')).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Mark it Ready' })); });
    await waitFor(() => expect(actions.markAs).toHaveBeenCalledWith(expect.objectContaining({ postId: 'p1', state: 'ready' })));
    // The edit was saved before the press, so Ready is of what is on the screen.
    expect(actions.editPost).toHaveBeenCalledWith(expect.objectContaining({ postId: 'p1', lines: expect.objectContaining({ title: 'A NEW HEADLINE' }) }));
    expect(await screen.findByRole('button', { name: 'Mark it Posted' })).toBeInTheDocument();
  });

  it('gives a card for the room no caption and no Ready, and lists the whole kit on the schedule', () => {
    render(<KitBoard scope={scope} base="/groups/ecc" kit={kit} />);
    fireEvent.click(screen.getByRole('button', { name: /^Holding slide/ }));
    expect(screen.queryByRole('button', { name: 'Mark it Ready' })).toBeNull();
    expect(screen.getByText(/no caption and no posting day/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'The schedule' }));
    expect(screen.getByText(`Draft · 0 of ${posts.filter(post => post.state !== 'asset').length} Ready`)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Download all' })).toHaveAttribute('href', '/api/kit/kit-1/zip');
    expect(screen.getByRole('button', { name: 'Copy all captions' })).toBeInTheDocument();
  });
});
