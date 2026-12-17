import { describe, expect, it } from 'vitest';
import { landing, waitingFirst } from '@/lib/home/landing';

// openspec/changes/organizer-hub, design D6; openspec/changes/after-sign-in, design D1.
const group = (namespace: string, canStart: boolean, slug = 'workspace', parentLoopId: string | null = null) => ({ loopId: `${namespace}-${slug}`, parentLoopId, orgName: namespace, namespace, slug, canStart });
const placed = { placed: true }, unplaced = { placed: false };

describe('landing', () => {
  it('an organizer of two groups lands on the Home they last opened', () => {
    const groups = [group('aiclub', false), group('ezra', true), group('wine', true)];
    expect(landing(groups, '/groups/wine', '/', placed)).toBe('/groups/wine/home');
  });
  it('else on their first group in tree order', () => {
    expect(landing([group('zeta', true), group('ezra', true)], null, '/', placed)).toBe('/groups/ezra/home');
  });
  it('a remembered group they no longer run is passed over', () => {
    expect(landing([group('aiclub', false), group('ezra', true)], '/groups/aiclub', '/', placed)).toBe('/groups/ezra/home');
  });
  it('a group inside a group has its own address', () => {
    expect(landing([group('ezra', false), group('ezra', true, 'board', 'ezra-workspace')], '/groups/ezra/in/board', '/', placed)).toBe('/groups/ezra/in/board/home');
  });
  it('came from "Start your group": the start page, even for someone who runs a group', () => {
    expect(landing([], null, '/', { start: true, placed: true })).toBe('/groups/new');
    expect(landing([group('ezra', true)], '/groups/ezra', '/', { start: true, placed: false })).toBe('/groups/new');
  });
  it('a member of one group lands on that group', () => {
    expect(landing([group('aiclub', false)], null, '/', placed)).toBe('/groups/aiclub/team');
  });
  it('the groups inside it do not make it several', () => {
    expect(landing([group('emba', false), group('emba', false, 'team-1', 'emba-workspace')], null, '/', placed)).toBe('/groups/emba/team');
  });
  it('a member of several lands on their groups', () => {
    expect(landing([group('aiclub', false), group('ezra', false)], null, '/', placed)).toBe('/groups');
  });
  it('in no group: where the front door puts them, else their groups', () => {
    expect(landing([], null, '/', placed)).toBe('/');
    expect(landing([], null, '/groups', placed)).toBe('/groups');
    expect(landing([], null, 'https://elsewhere.test', placed)).toBe('/');
    expect(landing([], null, '/', unplaced)).toBe('/groups');
  });
});

describe('waitingFirst', () => {
  const g = (loopId: string, parentLoopId: string | null = null) => ({ loopId, parentLoopId });
  it('puts a group where something waits on the person first, with what is inside it', () => {
    const tree = [g('a'), g('a1', 'a'), g('b'), g('c'), g('c1', 'c')];
    expect(waitingFirst(tree, new Map([['b', 1]])).map(x => x.loopId)).toEqual(['b', 'a', 'a1', 'c', 'c1']);
    expect(waitingFirst(tree, new Map([['c1', 2]])).map(x => x.loopId)).toEqual(['c', 'c1', 'a', 'a1', 'b']);
  });
  it('with nothing waiting, keeps the order', () => {
    expect(waitingFirst([g('a'), g('b')], new Map()).map(x => x.loopId)).toEqual(['a', 'b']);
  });
});
