// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { activityKeys } from '@/lib/campus/words';

// Spec: openspec/changes/conditional-intents/specs/conditional-intents, "A close want is offered first".
describe('activityKeys', () => {
  it('jogging is running, whether typed or tagged', () => {
    expect(activityKeys('jogging along the river')).toEqual(['run']);
    expect(activityKeys('Run the island', ['running'])).toEqual(['run']);
    expect(activityKeys('', ['@jogging'])).toEqual(['run']);
  });
  it('broad words never count', () => {
    expect(activityKeys('get some exercise and food, then a party')).toEqual([]);
  });
  it('words the table does not know give nothing', () => {
    expect(activityKeys('learn to knit')).toEqual([]);
  });
  it('several activities, each once', () => {
    expect(activityKeys('hike then swim, then hiking again').sort()).toEqual(['hike', 'swim']);
  });
});
