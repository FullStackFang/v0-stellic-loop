import { z } from 'zod';
import type { ToolPicture } from '@/components/tools/tool-icon';

// Jobs (openspec organizer-hub, design D1): tools that each start one ask through a short guided flow, one question
// a screen, then the finished ask with one Create pill. A job is an entry here, as a connector is an entry in SHELF
// (lib/tools/shelf.ts): adding a job is adding an entry. tool-gladys, tool-nat and tool-members add the rest.

export type JobKey = 'headcount' | 'when' | 'vote' | 'signatures' | 'dues' | 'chip' | 'outreach' | 'door' | 'book' | 'suggest';
/** One screen of a guided flow. `text` is one line, `when` a closing time in the group's timezone, `number` a whole number. */
export type Question = { key: string; ask: string; hint: string; kind: 'text' | 'when' | 'number'; optional?: true; ideas?: readonly string[]; label: string };
/** What createAsk takes, less the group. */
export type AskInput = { question: string; kind: 'one' | 'many'; options: string[]; closesAt: string; reveal: 'named' | 'counts'; minCount?: number; job: JobKey;
  /** A vote (tool-gladys): Loopd chases it, and it may be put to chosen members only. */
  chase?: true; voters?: string[] };
export type Job = { key: JobKey; name: string; line: string; questions: readonly Question[]; build: (answers: Record<string, string>) => AskInput };

/** A headcount's options: its yes is the first and its maybe the second (lib/home/home.ts reads them by place). */
export const HEADCOUNT_OPTIONS = ["I'm in", 'Maybe', "Can't"];
const headcountAnswers = z.object({
  what: z.string().trim().min(1).max(200),
  closes: z.string().regex(/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  least: z.string().trim().regex(/^\d{0,5}$/).optional(),
});

/** Get a vote's answers, as its own flow (app/groups/vote-flow.tsx) posts them: options one a line, chosen members by id. */
const voteAnswers = z.object({
  question: z.string().trim().min(1).max(200),
  options: z.string().max(400),
  many: z.enum(['', '1']).optional(),
  voters: z.string().max(500 * 37),
  closes: z.string().regex(/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  reveal: z.enum(['named', 'counts']),
  chase: z.enum(['', '1']).optional(),
});
export const YES_NO = ['Yes', 'No'];

export const JOBS: readonly Job[] = [
  {
    key: 'headcount', name: 'Get a headcount', line: 'Find out who is in, by when, and whether you have enough. Loopd reminds whoever has not answered, without naming them.',
    questions: [
      { key: 'what', label: 'For', ask: 'What are you counting heads for?', hint: 'Members see this as the question.', kind: 'text', ideas: ['Friday drinks', 'Pitch practice', 'Build night'] },
      { key: 'closes', label: 'Closes', ask: 'When should answers close?', hint: 'Loopd reminds whoever has not answered before then.', kind: 'when' },
      { key: 'least', label: 'At least', ask: 'How many do you need, at least?', hint: 'Leave it empty if any number will do.', kind: 'number', optional: true },
    ],
    build: raw => {
      const answers = headcountAnswers.parse(raw), least = answers.least ? Number(answers.least) : 0;
      return { question: answers.what, kind: 'one', options: HEADCOUNT_OPTIONS, closesAt: answers.closes, reveal: 'named', job: 'headcount', ...(least > 0 ? { minCount: least } : {}) };
    },
  },
  {
    // Its screens are its own (app/groups/vote-flow.tsx); these keys are what that flow posts.
    key: 'vote', name: 'Get a vote', line: 'One question and a closing time. Loopd chases whoever has not voted until it is in.',
    questions: [
      { key: 'question', label: 'Question', ask: 'What are you voting on?', hint: 'Members see exactly this, with the options under it.', kind: 'text' },
      { key: 'options', label: 'Options', ask: 'What can they pick?', hint: '', kind: 'text', optional: true },
      { key: 'many', label: 'Several allowed', ask: '', hint: '', kind: 'text', optional: true },
      { key: 'voters', label: 'Who votes', ask: 'Who votes?', hint: '', kind: 'text', optional: true },
      { key: 'closes', label: 'Closes', ask: 'When does it close?', hint: '', kind: 'when' },
      { key: 'reveal', label: 'Results', ask: 'What do results show?', hint: '', kind: 'text' },
      { key: 'chase', label: 'Chasing', ask: '', hint: '', kind: 'text', optional: true },
    ],
    build: raw => {
      const answers = voteAnswers.parse(raw);
      const own = answers.options.split('\n').map(option => option.trim()).filter(Boolean), voters = answers.voters.split(',').map(id => id.trim()).filter(Boolean);
      return { question: answers.question, kind: own.length && answers.many === '1' ? 'many' : 'one', options: own.length ? own : YES_NO, closesAt: answers.closes, reveal: answers.reveal, job: 'vote',
        ...(answers.chase === '1' ? { chase: true as const } : {}), ...(voters.length ? { voters } : {}) };
    },
  },
];
export const jobOf = (key: string) => JOBS.find(job => job.key === key) ?? null;

/** Every job the Tools page lists, built or not, in its sections. A job not built is shown as Soon and is not pressable. */
export type Listed = { key: JobKey; name: string; line: string; picture: ToolPicture; section: 'answers' | 'money' | 'reach' | 'missing'; href?: (base: string) => string };
export const SECTIONS = { answers: 'Get answers', money: 'Paperwork and money', reach: 'Reach people', missing: 'Not here yet' } as const;
/** The group a page's base names, as Loopd When takes it (lib/when/groups.ts groupByRef): `/groups/ns` is `ns`, `/groups/ns/in/slug` is `ns/slug`. */
const whenFor = (base: string) => `/when/new?group=${encodeURIComponent(base.replace(/^\/groups\//, '').replace('/in/', '/'))}`;
export const CATALOGUE: readonly Listed[] = [
  { key: 'headcount', name: 'Get a headcount', line: 'Find out who is in, by when, and whether you have enough.', picture: 'count', section: 'answers', href: base => `${base}/tools/headcount` },
  { key: 'when', name: 'Find a time', line: 'Everyone paints the hours they are free. You pick the time and send it.', picture: 'when', section: 'answers', href: whenFor },
  { key: 'vote', name: 'Get a vote', line: 'One question and a closing time. Loopd chases the board until it is in.', picture: 'vote', section: 'answers', href: base => `${base}/tools/vote` },
  { key: 'signatures', name: 'Collect signatures', line: 'A form to sign, a target, and who still has to.', picture: 'sign', section: 'money' },
  { key: 'dues', name: 'Collect dues', line: 'An amount, a date, who has paid. Reminders that name nobody.', picture: 'dues', section: 'money', href: base => `${base}/money` },
  { key: 'chip', name: 'Chip in', line: 'A goal and a window. People give what they like, and see the total climb.', picture: 'chip', section: 'money' },
  { key: 'outreach', name: 'Campaign kit', line: 'One event in, a dated kit of on-brand graphics and captions out.', picture: 'out', section: 'reach', href: base => `${base}/tools/kit` },
  { key: 'door', name: 'Check people in', line: 'At the door, straight from the headcount.', picture: 'door', section: 'reach' },
  { key: 'book', name: 'Book a place', line: 'You book and pay once; everyone who says I’m in gets a ticket and pays you back.', picture: 'book', section: 'reach' },
  { key: 'suggest', name: 'Suggest a tool', line: 'Tell us the job you keep doing by hand.', picture: 'new', section: 'missing' },
];
export const listed = (key: JobKey) => CATALOGUE.find(entry => entry.key === key)!;

/** The setup step Tools asks this once (design D5). Each answer names the job it wants pinned. */
export const HEADACHES = [
  { key: 'replies', label: 'Chasing replies', job: 'headcount' },
  { key: 'votes', label: 'Getting votes in', job: 'vote' },
  { key: 'signatures', label: 'Collecting signatures', job: 'signatures' },
  { key: 'marketing', label: 'Getting the word out', job: 'outreach' },
  { key: 'other', label: 'Something else', job: 'headcount' },
] as const satisfies readonly { key: string; label: string; job: JobKey }[];
export type Headache = typeof HEADACHES[number]['key'];
export const isHeadache = (value: string): value is Headache => HEADACHES.some(each => each.key === value);
/** The job pinned for an answer: its own when it is built, else Get a headcount until its change lands. */
export function keyJob(headache: Headache | null): Job {
  const wanted = HEADACHES.find(each => each.key === headache)?.job;
  return jobOf(wanted ?? 'headcount') ?? JOBS[0];
}

/** What to offer the day after an ask of this job is met or closes (design, "A next job"). */
export const NEXT: Partial<Record<JobKey, { job: JobKey; line: string }>> = {
  headcount: { job: 'door', line: 'Check people in at the door' },
};
