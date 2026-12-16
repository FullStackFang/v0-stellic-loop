import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { JOBS } from '@/lib/tools/jobs';

vi.mock('@/app/groups/hub-actions', () => ({ startJob: vi.fn(async () => ({ status: 'idle', message: '' })) }));
const { GuidedFlow } = await import('@/app/groups/guided-flow');

// openspec/changes/organizer-hub, design D1: one question a screen, then the finished ask with one Create pill.
describe('GuidedFlow', () => {
  it('walks Get a headcount one question a screen, by Next or Enter, and ends on the finished ask', () => {
    const job = JOBS[0];
    render(<GuidedFlow job={job.key} name={job.name} picture="count" questions={job.questions} scope={{ orgId: 'o', loopId: 'l' }} back="/groups/aiclub" />);
    expect(screen.getByRole('heading', { name: 'What are you counting heads for?' })).toBeInTheDocument();
    const next = screen.getByRole('button', { name: /Next/ });
    expect(next).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Build night' }));
    fireEvent.click(next);
    expect(screen.getByRole('heading', { name: 'When should answers close?' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('When should answers close?'), { target: { value: '2099-03-05T18:00' } });
    fireEvent.keyDown(screen.getByLabelText('When should answers close?'), { key: 'Enter' });
    // The fewest number may be left empty.
    expect(screen.getByRole('button', { name: /Next/ })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(screen.getByRole('heading', { name: 'Here is your headcount.' })).toBeInTheDocument();
    expect(screen.getByText('Build night')).toBeInTheDocument();
    expect(screen.getByText('Any number')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create' })).toBeInTheDocument();
    // Every answer goes with the one form.
    const form = screen.getByRole('form', { name: 'Get a headcount' }) as HTMLFormElement;
    expect(Object.fromEntries(new FormData(form))).toMatchObject({ job: 'headcount', 'a-what': 'Build night', 'a-closes': '2099-03-05T18:00', 'a-least': '', back: '/groups/aiclub' });
    expect(screen.getByRole('link', { name: 'Close' }).getAttribute('href')).toBe('/groups/aiclub/home');
  });
});
