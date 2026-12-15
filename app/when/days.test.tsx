import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { slotsOf } from '@/lib/when/slots';
import { Grid } from './[id]/grid';
import { Pick } from './[id]/pick';
import { CreateForm } from './new/create-form';

vi.mock('./actions', () => ({ createPollAction: vi.fn(async () => null), updatePollAction: vi.fn(async () => null), sendPollAction: vi.fn(async () => null), openedAction: vi.fn() }));
afterEach(() => { cleanup(); sessionStorage.clear(); });

const TUE7 = '2026-12-02T00:00:00.000Z';
const day = (name: string) => screen.getByRole('button', { name });
const field = (name: string) => document.querySelector<HTMLInputElement>(`input[name="${name}"]`)!.value;

it('picks the days and the last day to answer on one calendar, with weekends left out until asked for', () => {
  render(<CreateForm signIn={null} today="2026-11-22" head={null} edit="abcdefghijkl"
    first={{ title: '', startDate: '2026-11-25', endDate: '2026-11-27', hourStart: '17', hourEnd: '22', expectedSize: '7', by: '2026-11-24', threshold: 'two_thirds', weekends: '0', duration: '60' }} />);
  expect(screen.getByRole('radio', { name: '1 hr' })).toBeChecked();
  fireEvent.click(screen.getByRole('radio', { name: '45 min' }));
  expect(screen.getByRole('radio', { name: '45 min' })).toBeChecked();
  expect(day('Sat 28 Nov')).toBeDisabled();
  expect(day('Sat 21 Nov')).toBeDisabled();
  fireEvent.click(day('Mon 30 Nov'));
  expect(screen.getByText('Now tap the last day')).toBeInTheDocument();
  fireEvent.click(day('Fri 4 Dec'));
  expect([field('startDate'), field('endDate'), field('weekends')]).toEqual(['2026-11-30', '2026-12-04', '0']);
  expect(screen.getByRole('button', { name: /The days/ })).toHaveTextContent('30 Nov to 4 Dec');
  // the second tap may be the earlier day: the days between fill in all the same
  fireEvent.click(day('Fri 4 Dec')); fireEvent.click(day('Wed 2 Dec'));
  expect([field('startDate'), field('endDate')]).toEqual(['2026-12-02', '2026-12-04']);
  // a run can be longer than two weeks
  fireEvent.click(day('Mon 30 Nov')); fireEvent.click(day('Wed 16 Dec'));
  expect([field('startDate'), field('endDate')]).toEqual(['2026-11-30', '2026-12-16']);
  fireEvent.click(day('Mon 30 Nov')); fireEvent.click(day('Fri 4 Dec'));
  fireEvent.click(screen.getByRole('button', { name: 'Weekends: left out' }));
  expect(day('Sat 28 Nov')).toBeEnabled();
  expect(field('weekends')).toBe('1');
  fireEvent.click(screen.getByRole('button', { name: /Answer by/ }));
  // any day up to the last day of the poll, and none after it
  expect(day('Tue 1 Dec')).toBeEnabled();
  expect(day('Sat 5 Dec')).toBeDisabled();
  fireEvent.click(day('Thu 26 Nov'));
  expect(screen.getByRole('button', { name: /Answer by/ })).toHaveTextContent('Thu 26 Nov');
});

it('fills a run of weeks, up to three months, and says so past that', () => {
  render(<CreateForm signIn={null} today="2026-11-22" head={null}
    first={{ title: '', startDate: '2026-11-25', endDate: '2026-11-27', hourStart: '17', hourEnd: '22', expectedSize: '2', by: '2026-11-24', threshold: 'two_thirds', weekends: '0', duration: '60' }} />);
  const on = screen.getByRole('button', { name: 'Later' });
  fireEvent.click(day('Wed 16 Dec'));
  for (let press = 0; press < 3; press++) fireEvent.click(on);
  fireEvent.click(day('Mon 1 Feb'));
  expect([field('startDate'), field('endDate')]).toEqual(['2026-12-16', '2027-02-01']);
  fireEvent.click(day('Mon 1 Feb'));
  for (let press = 0; press < 5; press++) fireEvent.click(on);
  fireEvent.click(day('Mon 10 May'));
  expect(screen.getByText('Three months at most')).toBeInTheDocument();
  expect([field('startDate'), field('endDate')]).toEqual(['2027-02-01', '2027-02-01']);
  fireEvent.click(day('Mon 3 May'));
  expect([field('startDate'), field('endDate')]).toEqual(['2027-02-01', '2027-05-03']);
});

it('reaches a year ahead, and no further', () => {
  render(<CreateForm signIn={null} today="2026-11-22" head={null} edit="abcdefghijkl"
    first={{ title: '', startDate: '2026-11-25', endDate: '2026-11-27', hourStart: '17', hourEnd: '22', expectedSize: '7', by: '2026-11-24', threshold: 'two_thirds', weekends: '1', duration: '60' }} />);
  const on = screen.getByRole('button', { name: 'Later' });
  for (let press = 0; press < 17; press++) fireEvent.click(on);
  expect(on).toBeDisabled();
  expect(day('Tue 23 Nov')).toBeDisabled();
  fireEvent.click(day('Wed 17 Nov')); fireEvent.click(day('Mon 22 Nov'));
  expect([field('startDate'), field('endDate')]).toEqual(['2027-11-17', '2027-11-22']);
  fireEvent.click(screen.getByRole('button', { name: /Answer by/ }));
  fireEvent.click(day('Fri 19 Nov'));
  expect(screen.getByRole('button', { name: /Answer by/ })).toHaveTextContent('Fri 19 Nov');
});

it('moves the last day to answer ahead of the days when they are moved before it', () => {
  render(<CreateForm signIn={null} today="2026-11-22" head={null} edit="abcdefghijkl"
    first={{ title: '', startDate: '2026-11-30', endDate: '2026-12-04', hourStart: '17', hourEnd: '22', expectedSize: '7', by: '2026-11-27', threshold: 'two_thirds', weekends: '1', duration: '60' }} />);
  fireEvent.click(day('Tue 24 Nov'));
  expect(screen.getByRole('button', { name: /Answer by/ })).toHaveTextContent('Mon 23 Nov');
});

it('asks three things of a new poll: what, which hours and which days', () => {
  render(<CreateForm signIn={null} today="2026-11-22" head={null}
    first={{ title: '', startDate: '2026-11-25', endDate: '2026-11-27', hourStart: '17', hourEnd: '22', expectedSize: '2', by: '2026-11-24', threshold: 'two_thirds', weekends: '1', duration: '60' }} />);
  expect(screen.getByLabelText('What are you planning')).toBeInTheDocument();
  expect(screen.getByLabelText('From this hour')).toHaveValue('17');
  expect(screen.getByLabelText('To this hour')).toHaveValue('22');
  for (const gone of [/Answer by/, 'Majority', '1 hr']) expect(screen.queryByText(gone)).toBeNull();
  expect(screen.queryByLabelText('How many people')).toBeNull();
  expect(screen.queryByLabelText('Where, if you know')).toBeNull();
  expect([field('expectedSize'), field('threshold'), field('duration')]).toEqual(['2', 'two_thirds', '60']);
  // hours the wrong way round are said on the form, and the button waits
  fireEvent.change(screen.getByLabelText('To this hour'), { target: { value: '9' } });
  expect(screen.getByRole('alert')).toHaveTextContent('"To this hour" has to be later than "From this hour".');
  expect(screen.getByRole('button', { name: 'Create the link' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('To this hour'), { target: { value: '22' } });
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.click(day('Mon 30 Nov')); fireEvent.click(day('Fri 4 Dec'));
  expect([field('startDate'), field('endDate')]).toEqual(['2026-11-30', '2026-12-04']);
  expect(screen.getByRole('button', { name: 'Create the link' })).toBeInTheDocument();
});

it('shows a long poll five days at a time, the first days first, and says the best of each set', () => {
  const slots = slotsOf({ startDate: '2026-11-25', endDate: '2026-12-07', hourStart: 17, hourEnd: 22, timezone: 'America/New_York' });
  render(<Grid slots={slots} free={{ [TUE7]: [{ personId: 'a', name: 'Josh', face: '/animals/01.webp' }, { personId: 'b', name: 'Priya', face: '/animals/02.webp' }] }} onSave={async () => null} after="Saved." size={7}
    best={[{ at: TUE7, dow: 'Tue', date: '1 Dec', time: '7 pm', line: '2 of 7 can make it', people: [] }]} />);
  expect(day('Wed 25, 5 pm')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Mon 30, 5 pm' })).toBeNull();
  const sets = screen.getAllByRole('button', { name: /Best is/ });
  expect(sets.map(set => set.textContent)).toEqual(['Best is 0 of 725 to 29 Nov', 'Best is 2 of 730 Nov to 4 Dec1', 'Best is 0 of 75 to 7 Dec']);
  fireEvent.click(sets[2]);
  expect(day('Mon 7, 5 pm')).toBeInTheDocument();
  fireEvent.click(day('Show Tue 1 Dec, 7 pm'));
  expect(day('Tue 1, 7 pm')).toHaveTextContent('2');
  expect(sets[1]).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(day('Tue 1, 7 pm'));
  expect(sets[1]).toHaveTextContent('Best is 3 of 7');
  expect(day('Tue 1, 7 pm')).toHaveTextContent('31');
  expect(screen.getByText('3 of 7 can make it, you too')).toBeInTheDocument();
});

it('shows the grid to someone who cannot paint, with the action in place of Save', () => {
  const slots = slotsOf({ startDate: '2026-11-30', endDate: '2026-12-04', hourStart: 17, hourEnd: 22, timezone: 'America/New_York' });
  render(<Grid slots={slots} free={{ [TUE7]: [{ personId: 'a', name: 'Josh', face: '/animals/01.webp' }, { personId: 'b', name: 'Priya', face: '/animals/02.webp' }] }} size={7} won={TUE7} action={<a href="/in">Sign in to add your times</a>} />);
  expect(screen.queryByRole('button', { name: 'Save my times' })).toBeNull();
  expect(screen.getByText('Best so far')).toBeInTheDocument();
  expect(screen.getByText('Tue 1 Dec, 7 pm')).toBeInTheDocument();
  expect(screen.getByText('2 of 7 can make it')).toBeInTheDocument();
  expect(screen.getAllByRole('img').map(each => each.getAttribute('alt'))).toEqual(['Josh', 'Priya']);
  fireEvent.click(screen.getByLabelText('Mon 30, 5 pm: 0 free'));
  expect(screen.getByText('This time')).toBeInTheDocument();
  expect(screen.getByText('Nobody yet')).toBeInTheDocument();
  expect(screen.getByLabelText('Tue 1, 7 pm: 2 free')).toHaveClass('won');
  expect(screen.getByRole('link', { name: 'Sign in to add your times' })).toBeInTheDocument();
});

it('changes a poll with the same form, filled in, and keeps nothing in the tab', () => {
  render(<CreateForm signIn={null} today="2026-11-22" head={null} edit="abcdefghijkl"
    first={{ title: 'Pitch practice', startDate: '2026-11-30', endDate: '2026-12-04', hourStart: '17', hourEnd: '22', expectedSize: '7', by: '2026-11-27', threshold: 'majority', weekends: '0', duration: '45' }} />);
  expect(screen.getByLabelText('What are you planning')).toHaveValue('Pitch practice');
  expect(screen.getByRole('radio', { name: '45 min' })).toBeChecked();
  expect(field('pollId')).toBe('abcdefghijkl');
  fireEvent.click(screen.getByRole('radio', { name: '1 hr 30' }));
  expect(sessionStorage.getItem('wn-new')).toBeNull();
  expect(screen.getByRole('button', { name: 'Save the changes' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Back to the poll' })).toHaveAttribute('href', '/when/abcdefghijkl');
});

it('lets the organizer start a quarter past and say how long it runs', () => {
  render(<Pick pollId="abcdefghijkl" goesTo={3} as="Maya" minutes={90} choices={[
    { at: TUE7, dow: 'Tue', date: '1 Dec', time: '7 pm', hour: 19, line: '3 of 7', people: [] },
    { at: '2026-12-02T01:00:00.000Z', dow: 'Tue', date: '1 Dec', time: '8 pm', hour: 20, line: '2 of 7', people: [] }]} />);
  expect(screen.getByRole('heading', { name: 'The meeting Tue 1 Dec, 7 to 8:30 pm' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('radio', { name: '7:15' }));
  fireEvent.click(screen.getByRole('radio', { name: '45 min' }));
  expect(screen.getByRole('heading', { name: 'The meeting Tue 1 Dec, 7:15 to 8 pm' })).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('radio')[1]);
  expect(screen.getByRole('heading', { name: 'The meeting Tue 1 Dec, 8:15 to 9 pm' })).toBeInTheDocument();
  expect(screen.getByRole('radio', { name: '8:15' })).toBeChecked();
});
