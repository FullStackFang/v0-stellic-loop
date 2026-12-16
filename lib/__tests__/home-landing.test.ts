import { describe, expect, it } from 'vitest';
import { landing } from '@/lib/home/landing';

// openspec/changes/organizer-hub, design D6.
const group = (namespace: string, canStart: boolean, slug = 'workspace', parentLoopId: string | null = null) => ({ loopId: `${namespace}-${slug}`, parentLoopId, orgName: namespace, namespace, slug, canStart });

describe('landing', () => {
  it('an organizer of two groups lands on the Home they last opened', () => {
    const groups = [group('aiclub', false), group('ezra', true), group('wine', true)];
    expect(landing(groups, '/groups/wine', '/')).toBe('/groups/wine/home');
  });
  it('else on their first group in tree order', () => {
    expect(landing([group('zeta', true), group('ezra', true)], null, '/')).toBe('/groups/ezra/home');
  });
  it('a remembered group they no longer run is passed over', () => {
    expect(landing([group('aiclub', false), group('ezra', true)], '/groups/aiclub', '/')).toBe('/groups/ezra/home');
  });
  it('a group inside a group has its own address', () => {
    expect(landing([group('ezra', false), group('ezra', true, 'board', 'ezra-workspace')], '/groups/ezra/in/board', '/')).toBe('/groups/ezra/in/board/home');
  });
  it('a member only lands where they did before, and nowhere else', () => {
    expect(landing([group('aiclub', false)], '/groups/aiclub', '/groups')).toBe('/groups');
    expect(landing([], null, '/')).toBe('/');
    expect(landing([], null, 'https://elsewhere.test')).toBe('/');
  });
});
