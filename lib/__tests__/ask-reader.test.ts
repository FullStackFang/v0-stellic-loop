// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { cleanReading, corrections, readByRules, readConditions, type ModelCall } from '@/lib/asks/reader';

// Spec: openspec/changes/tool-members/specs/ask-conditions, "Conditions are parsed and confirmed".
const MAYA = { id: '00000000-0000-4000-8000-000000000001', name: 'Maya Chen' };
const DEV = { id: '00000000-0000-4000-8000-000000000002', name: 'Dev Shah' };
const members = [MAYA, DEV];
afterEach(() => { vi.unstubAllEnvs(); });

it('reads fewest people and most cost', () => {
  expect(readByRules("if at least five come and it's under $20", members)).toEqual({ min_people: 5, max_cost: 20 });
  expect(readByRules('6+ people', members)).toEqual({ min_people: 6 });
  expect(readByRules('$15 or less', members)).toEqual({ max_cost: 15 });
});

it('reads a member named, going or not', () => {
  expect(readByRules("if maya's going", members)).toEqual({ with_person: MAYA.id });
  expect(readByRules('not if Dev comes', members)).toEqual({ not_with: DEV.id });
  // A name is a whole word: a member called P is not in every line with a p.
  expect(readByRules('if the pizza is good', [{ id: DEV.id, name: 'P' }])).toEqual({ other: 'if the pizza is good' });
});

it('keeps what it cannot read as other', () => {
  expect(readByRules('only if it is not raining', members)).toEqual({ other: 'only if it is not raining' });
  expect(readByRules('', members)).toEqual({});
});

it('uses the model only when switched on, and checks what it says', async () => {
  const call: ModelCall = vi.fn(async () => '{"min_people":4,"with_person":"Maya Chen"}');
  expect(await readConditions('if 4 of us and Maya', members, call)).toEqual({ conditions: { min_people: 4, with_person: MAYA.id }, reader: 'rules' });
  expect(call).not.toHaveBeenCalled();
  vi.stubEnv('ASK_READER_MODEL', 'on');
  expect(await readConditions('if 4 of us and Maya', members, call)).toEqual({ conditions: { min_people: 4, with_person: MAYA.id }, reader: 'model' });
  const bad: ModelCall = async () => '{"with_person":"Someone Else","min_people":900}';
  expect((await readConditions('if at least 3', members, bad)).reader).toBe('rules');
  const broken: ModelCall = async () => { throw new Error('timeout'); };
  expect(await readConditions('if at least 3', members, broken)).toEqual({ conditions: { min_people: 3 }, reader: 'rules' });
});

it('maps names and drops unknown keys from a reading', () => {
  expect(cleanReading('Sure: {"not_with":"dev shah","colour":"red"}', members)).toEqual({ not_with: DEV.id });
  expect(cleanReading('no json here', members)).toBeNull();
});

it('records each change the member made', () => {
  expect(corrections({ min_people: 5, max_cost: 20 }, { min_people: 4, max_cost: 20 }, 'T')).toEqual([{ at: 'T', key: 'min_people', from: 5, to: 4 }]);
  expect(corrections({ min_people: 5 }, {}, 'T')).toEqual([{ at: 'T', key: 'min_people', from: 5, to: null }]);
});
