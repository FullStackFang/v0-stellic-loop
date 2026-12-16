import { describe, expect, it } from 'vitest';
import { bottleneck, type AskCounts } from '@/lib/home/bottleneck';

// openspec/changes/organizer-hub, design D3: the first that holds, counts only.
const counts = (over: Partial<AskCounts> = {}): AskCounts => ({ needsHost: false, hasHost: false, threshold: null, yes: 0, maybesLapsingSoon: 0, waiting: 0, ...over });

describe('bottleneck', () => {
  it('needs a host before anything else', () => {
    expect(bottleneck(counts({ needsHost: true, threshold: 8, yes: 2, waiting: 5 }))).toEqual({ kind: 'host', line: 'Needs a host' });
  });
  it('a host offered moves on to the next case', () => {
    expect(bottleneck(counts({ needsHost: true, hasHost: true, waiting: 1 })).kind).toBe('waiting');
  });
  it('short of a threshold: the spec scenario, 6 of 8 with 3 not answered', () => {
    expect(bottleneck(counts({ threshold: 8, yes: 6, waiting: 3 }))).toEqual({ kind: 'short', line: '2 short of 8' });
  });
  it('maybes lapsing within the day come after the threshold', () => {
    expect(bottleneck(counts({ threshold: 8, yes: 8, maybesLapsingSoon: 2, waiting: 4 }))).toEqual({ kind: 'lapse', line: '2 maybes lapse tomorrow' });
    expect(bottleneck(counts({ maybesLapsingSoon: 1 })).line).toBe('1 maybe lapses tomorrow');
  });
  it('waiting on people', () => {
    expect(bottleneck(counts({ waiting: 3 }))).toEqual({ kind: 'waiting', line: 'Waiting on 3 people' });
    expect(bottleneck(counts({ waiting: 1 })).line).toBe('Waiting on 1 person');
  });
  it('ready when everyone answered and the threshold is reached', () => {
    expect(bottleneck(counts({ threshold: 8, yes: 9 }))).toEqual({ kind: 'ready', line: 'Ready' });
    expect(bottleneck(counts())).toEqual({ kind: 'ready', line: 'Ready' });
  });
  it('never carries anything but counts', () => {
    for (const over of [{ needsHost: true }, { threshold: 4, yes: 1 }, { maybesLapsingSoon: 3 }, { waiting: 2 }, {}])
      expect(bottleneck(counts(over)).line).toMatch(/^(Needs a host|Ready|\d+ (short of \d+|maybes? lapses? tomorrow)|Waiting on \d+ (person|people))$/);
  });
});
