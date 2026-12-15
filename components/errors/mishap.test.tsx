import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Mishap, sayWrong } from './mishap';

const sent = vi.fn(async () => new Response(null, { status: 204 }));
beforeEach(() => { vi.stubGlobal('fetch', sent); sent.mockClear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const refuse = (reason: unknown) => act(() => { window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason })); });

it('says so when something fails that nothing else caught, and writes it to the log', () => {
  render(<Mishap />);
  expect(screen.queryByRole('alert')).toBeNull();
  refuse(new Error('Failed to fetch'));
  expect(screen.getByRole('alert')).toHaveTextContent('That did not work. Try again.');
  expect(sent).toHaveBeenCalledWith('/api/errors', expect.objectContaining({ body: JSON.stringify({ code: 'press', path: '/', message: 'Failed to fetch' }) }));
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('alert')).toBeNull();
});

it('says nothing for a request dropped on purpose or a move to another page', () => {
  render(<Mishap />);
  refuse(Object.assign(new Error('gone'), { name: 'AbortError' }));
  refuse(Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;replace;/c;307;' }));
  expect(screen.queryByRole('alert')).toBeNull();
  expect(sent).not.toHaveBeenCalled();
});

it('says what any part of the app asks it to, and goes after a while', () => {
  vi.useFakeTimers();
  render(<Mishap />);
  act(() => sayWrong('That poll is too long.'));
  expect(screen.getByRole('alert')).toHaveTextContent('That poll is too long.');
  act(() => { vi.advanceTimersByTime(7100); });
  expect(screen.queryByRole('alert')).toBeNull();
});
