import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { holdPress, PressWait } from './press-wait';

afterEach(() => { cleanup(); vi.useRealTimers(); history.replaceState(null, '', '/'); });

/* eslint-disable @next/next/no-html-link-for-pages -- plain links stand in for Next's, which this test does not load */
// The app's links are Next's, which take the press themselves and move without leaving the page.
const stay = (event: React.MouseEvent) => event.preventDefault();
const page = () => render(<><a href="/groups/team-1/team" onClick={stay}>Team 1</a><a href="/" onClick={stay}>Here</a>
  <a href="https://example.com/" onClick={stay}>Elsewhere</a><a href="/c/doodles" onClick={stay}>Doodles<span className="seats-linkwait" /></a>
  <a href="/when/1/calendar.ics" download onClick={stay}>File</a><a href="/c/cornell-tech" data-stay onClick={stay}>Locked</a><PressWait /></>);

it('marks a pressed link and says a page is waiting, for the one ticket, until the address changes; no small one on the link', () => {
  vi.useFakeTimers();
  const { container } = page(), link = screen.getByRole('link', { name: 'Team 1' });
  expect(container.querySelector('.seats-press')).toBeNull();
  fireEvent.click(link);
  expect(link).toHaveAttribute('data-going');
  expect(container.querySelector('[data-seats-wait="page"]')).not.toBeNull();
  expect(container.querySelector('.seats-press')).toBeNull();
  history.replaceState(null, '', '/groups/team-1/team');
  act(() => { vi.advanceTimersByTime(100); });
  expect(link).not.toHaveAttribute('data-going');
  expect(container.querySelector('[data-seats-wait]')).toBeNull();
});

it('lets go by itself when the page never comes', () => {
  vi.useFakeTimers();
  const { container } = page(), link = screen.getByRole('link', { name: 'Team 1' });
  fireEvent.click(link);
  act(() => { vi.advanceTimersByTime(8100); });
  expect(link).not.toHaveAttribute('data-going');
  expect(container.querySelector('[data-seats-wait]')).toBeNull();
});

it('leaves alone a link to this page, a link out of the app, a press that opens a new tab, a link that holds its own, a file and a link answered where it stands', () => {
  const { container } = page();
  fireEvent.click(screen.getByRole('link', { name: 'Here' }));
  fireEvent.click(screen.getByRole('link', { name: 'Elsewhere' }));
  fireEvent.click(screen.getByRole('link', { name: 'Team 1' }), { ctrlKey: true });
  fireEvent.click(screen.getByRole('link', { name: 'Doodles' }));
  fireEvent.click(screen.getByRole('link', { name: 'File' }));
  fireEvent.click(screen.getByRole('link', { name: 'Locked' }));
  expect(container.querySelector('[data-going]')).toBeNull();
  expect(container.querySelector('[data-seats-wait]')).toBeNull();
});

it('holds the small one on a pressed button while its answer is slow, and shows nothing for a fast one', () => {
  vi.useFakeTimers();
  let release = () => {};
  const { container } = render(<><button onClick={() => { release = holdPress(); }}>Save</button><PressWait /></>), button = screen.getByRole('button', { name: 'Save' });
  button.getBoundingClientRect = () => ({ left: 10, top: 10, right: 90, bottom: 40, width: 80, height: 30, x: 10, y: 10, toJSON: () => ({}) });
  fireEvent.click(button);
  act(() => { vi.advanceTimersByTime(100); release(); });
  act(() => { vi.advanceTimersByTime(1000); });
  expect(container.querySelector('.seats-press')).toBeNull();
  fireEvent.click(button);
  act(() => { vi.advanceTimersByTime(350); });
  expect(container.querySelector('.seats-press .seats-sm')).not.toBeNull();
  act(() => { release(); });
  act(() => { vi.advanceTimersByTime(500); });
  expect(container.querySelector('.seats-press')).toBeNull();
});
