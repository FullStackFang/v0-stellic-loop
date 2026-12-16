import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { ToolIcon, type ToolPicture } from './tool-icon';

const TOOLS: ToolPicture[] = ['count', 'when', 'vote', 'sign', 'out', 'door', 'chat', 'dues', 'book', 'chip', 'new'];

afterEach(cleanup);

describe('ToolIcon', () => {
  it.each(TOOLS)('draws %s as a tilted picture on its tile', tool => {
    const { container } = render(<ToolIcon tool={tool} />);
    const tile = container.querySelector('span.ti')!;
    expect(tile.classList.contains(`ti-${tool}`)).toBe(true);
    expect(tile.getAttribute('aria-hidden')).toBe('true');
    expect(tile.getAttribute('data-size')).toBe('card');
    const svg = tile.querySelector('svg')!;
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.querySelector('g')!.getAttribute('transform')).toBe('rotate(-5 12 12)');
    expect(svg.querySelectorAll('path, rect, circle').length).toBeGreaterThan(0);
    expect(svg.querySelector('use')).toBeNull();
  });

  it('draws the full ticket for the key headcount', () => {
    const { container } = render(<ToolIcon tool="count" size="key" className="extra" />);
    const tile = container.querySelector('span.ti')!;
    expect(tile.getAttribute('data-size')).toBe('key');
    expect(tile.classList.contains('extra')).toBe(true);
    expect(tile.querySelector('path[data-ticket]')).not.toBeNull();
    expect(tile.querySelector('path[fill="var(--face)"]')).not.toBeNull();
    expect(tile.querySelector('path[fill="var(--stub)"]')).not.toBeNull();
  });

  it('draws other key tools as their object, not the ticket', () => {
    const { container } = render(<ToolIcon tool="when" size="key" />);
    expect(container.querySelector('path[data-ticket]')).toBeNull();
  });
});
