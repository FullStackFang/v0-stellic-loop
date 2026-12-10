// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { confirmed, pactFromFor, type MatchParty } from '@/lib/campus/pact';

// Spec: openspec/changes/im-in-if/specs/im-in-if, "Matching confirms everyone whose conditions hold, together"; design D5 with D0b.
const p = (id: string, o: Partial<MatchParty> = {}): MatchParty => ({ id, going: false, said: false, names: [], ...o });
const ids = (s: Set<string>) => [...s].sort();

describe('confirmed: any one of the people a person added', () => {
  it('a pair: A adds B, B says yes', () => {
    expect(ids(confirmed([p('A', { said: true, names: ['B'] }), p('B', { going: true })]))).toEqual(['A', 'B']);
  });

  it('the chain of three confirms only on C\'s yes', () => {
    const before = [p('A', { said: true, names: ['B'] }), p('B', { said: true, names: ['C'] }), p('C')];
    expect(ids(confirmed(before))).toEqual([]);
    const after = [before[0], before[1], p('C', { going: true })];
    expect(ids(confirmed(after))).toEqual(['A', 'B', 'C']);
  });

  it('the first yes of three confirms', () => {
    expect(ids(confirmed([p('A', { said: true, names: ['B', 'C', 'D'] }), p('B'), p('C', { going: true }), p('D')]))).toEqual(['A', 'C']);
  });

  it('nobody in when none has answered', () => {
    expect(ids(confirmed([p('A', { said: true, names: ['B', 'C'] }), p('B'), p('C')]))).toEqual([]);
  });

  it('two maybes that name each other confirm', () => {
    expect(ids(confirmed([p('A', { said: true, names: ['B'] }), p('B', { said: true, names: ['A'] })]))).toEqual(['A', 'B']);
  });

  it('going people are never removed, whoever they named', () => {
    expect(ids(confirmed([p('A', { going: true, names: ['B'] }), p('B')]))).toEqual(['A']);
  });

  it('an unproven sender is not in the set, so does not carry the person who named them', () => {
    // B said Maybe naming C but never proved the address: B is not in; A, who named only B, is not either.
    expect(ids(confirmed([p('A', { said: true, names: ['B'] }), p('B', { said: false, names: ['A'] })]))).toEqual([]);
  });

  it('a name that is not a party on the event is not a condition that holds', () => {
    expect(ids(confirmed([p('A', { said: true, names: ['nobody'] })]))).toEqual([]);
  });
});

describe('pactFromFor: who an invitation names', () => {
  const close = new Set(['maya@cornell.edu|sam@cornell.edu']);
  const s = (id: string, email: string, name: string | null) => ({ id, email, name });
  const MAYA = s('m', 'maya@cornell.edu', 'Maya'), DEV = s('d', 'dev@cornell.edu', 'Dev'), PRIYA = s('p', 'priya@cornell.edu', 'Priya');

  it('names a close sender', () => {
    expect(pactFromFor([MAYA], 'sam@cornell.edu', close)).toEqual({ names: ['Maya'], others: 0, named: ['m'] });
  });
  it('counts any other', () => {
    expect(pactFromFor([DEV], 'sam@cornell.edu', close)).toEqual({ names: [], others: 1, named: [] });
  });
  it('a mix gives both', () => {
    expect(pactFromFor([DEV, MAYA, PRIYA], 'sam@cornell.edu', close)).toEqual({ names: ['Maya'], others: 2, named: ['m'] });
  });
  it('nobody close gives only a count', () => {
    expect(pactFromFor([DEV, PRIYA], 'sam@cornell.edu', close)).toEqual({ names: [], others: 2, named: [] });
  });
  it('a close sender with no name is counted', () => {
    expect(pactFromFor([s('m', 'maya@cornell.edu', null)], 'sam@cornell.edu', close)).toEqual({ names: [], others: 1, named: [] });
  });
  it('the pair key is the same whichever way round', () => {
    expect(pactFromFor([s('x', 'sam@cornell.edu', 'Sam')], 'maya@cornell.edu', close).names).toEqual(['Sam']);
  });
});
