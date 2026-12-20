import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { JOBS } from '@/lib/tools/jobs';

vi.mock('@/app/groups/hub-actions', () => ({ startJob: vi.fn(async () => ({ status: 'idle', message: '' })) }));
const { VoteFlow, closings } = await import('@/app/groups/vote-flow');

const people = [
  { personId: '00000000-0000-4000-8000-000000000001', name: 'Ama', face: '/animals/1.webp' },
  { personId: '00000000-0000-4000-8000-000000000002', name: 'Ben', face: '/animals/2.webp' },
  { personId: '00000000-0000-4000-8000-000000000003', name: 'Cleo', face: '/animals/3.webp' },
];
const next = () => fireEvent.click(screen.getByRole('button', { name: /Next/ }));
const form = () => Object.fromEntries(new FormData(screen.getByRole('form', { name: 'Get a vote' }) as HTMLFormElement));

// openspec/changes/tool-gladys, tool-vote: the question, the options, who votes, when it closes, what results show,
// one a screen (public/demo/mockups-tool-gladys-hub.html), then the finished vote with one send pill.
describe('VoteFlow', () => {
  it('walks a yes/no vote for chosen members to the finished vote, chasing on', () => {
    render(<VoteFlow voters={people} scope={{ orgId: 'o', loopId: 'l' }} back="/groups/ezra" now={new Date('2026-12-16T10:00:00')} />);
    expect(screen.getByRole('heading', { name: 'What are you voting on?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Next/ })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('What are you voting on?'), { target: { value: 'Approve the Q1 budget?' } });
    fireEvent.keyDown(screen.getByLabelText('What are you voting on?'), { key: 'Enter' });
    expect(screen.getByRole('heading', { name: 'What can they pick?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yes or no' })).toHaveAttribute('aria-pressed', 'true');
    next();
    expect(screen.getByRole('heading', { name: 'Who votes?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Chosen members/ }));
    expect(screen.getByRole('button', { name: /Next/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Ama' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cleo' }));
    next();
    expect(screen.getByRole('heading', { name: 'When does it close?' })).toBeInTheDocument();
    expect(screen.getByText(/when it opens, halfway, and 24 hours before it closes/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fri 5pm' }));
    next();
    expect(screen.getByRole('heading', { name: 'What do results show?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Counts only/ }));
    next();
    expect(screen.getByRole('heading', { name: 'Here is your vote.' })).toBeInTheDocument();
    const summary = screen.getByRole('list', { name: 'Your vote' });
    expect(within(summary).getByText('Yes · No')).toBeInTheDocument();
    expect(within(summary).getByText('2 chosen: Ama, Cleo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send the vote to 2' })).toBeInTheDocument();
    expect(form()).toMatchObject({ job: 'vote', 'a-question': 'Approve the Q1 budget?', 'a-options': '', 'a-many': '', 'a-voters': `${people[0].personId},${people[2].personId}`,
      'a-closes': '2026-12-18T17:00', 'a-reveal': 'counts', 'a-chase': '1', back: '/groups/ezra' });
  });

  it('takes its own options, several allowed, for everyone, with chasing off', () => {
    render(<VoteFlow voters={people} scope={{ orgId: 'o', loopId: 'l' }} back="/groups/ezra" now={new Date('2026-12-16T10:00:00')} />);
    fireEvent.change(screen.getByLabelText('What are you voting on?'), { target: { value: 'Which pitches?' } });
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Your own options' }));
    fireEvent.change(screen.getByLabelText('Option 1'), { target: { value: 'Fund all three' } });
    expect(screen.getByRole('button', { name: /Next/ })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Option 2'), { target: { value: 'Wait a quarter' } });
    fireEvent.click(screen.getByRole('button', { name: 'Several allowed' }));
    next();
    expect(screen.getByRole('button', { name: /Everyone/ })).toHaveAttribute('aria-pressed', 'true');
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Chasing on' }));
    expect(screen.getByRole('button', { name: 'Chasing off' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'In a week' }));
    next();
    fireEvent.click(screen.getByRole('button', { name: /With names/ }));
    next();
    expect(screen.getByRole('button', { name: 'Send the vote to 3' })).toBeInTheDocument();
    expect(form()).toMatchObject({ 'a-options': 'Fund all three\nWait a quarter', 'a-many': '1', 'a-voters': '', 'a-closes': '2026-12-23T17:00', 'a-reveal': 'named', 'a-chase': '' });
  });

  it('builds what the flow posts into one chasing ask', () => {
    const vote = JOBS.find(job => job.key === 'vote')!;
    expect(vote.build({ question: 'Approve?', options: '', many: '', voters: `${people[0].personId},${people[1].personId}`, closes: '2026-12-18T17:00', reveal: 'counts', chase: '1' }))
      .toEqual({ question: 'Approve?', kind: 'one', options: ['Yes', 'No'], closesAt: '2026-12-18T17:00', reveal: 'counts', job: 'vote', chase: true, voters: [people[0].personId, people[1].personId] });
    expect(vote.build({ question: 'Which?', options: 'A\nB\n', many: '1', voters: '', closes: '2026-12-18T17:00', reveal: 'named', chase: '' }))
      .toEqual({ question: 'Which?', kind: 'many', options: ['A', 'B'], closesAt: '2026-12-18T17:00', reveal: 'named', job: 'vote' });
  });

  it('offers closing times from today, each once', () => {
    // A Wednesday: tomorrow is Thursday, Friday is two days off, a week is the next Wednesday.
    expect(closings(new Date('2026-12-16T10:00:00')).map(choice => [choice.label, choice.value])).toEqual([
      ['Tomorrow 5pm', '2026-12-17T17:00'], ['Fri 5pm', '2026-12-18T17:00'], ['In a week', '2026-12-23T17:00']]);
    // A Thursday: tomorrow is the Friday, so Friday is not offered twice.
    expect(closings(new Date('2026-12-17T10:00:00')).map(choice => choice.label)).toEqual(['Tomorrow 5pm', 'In a week']);
  });
});
