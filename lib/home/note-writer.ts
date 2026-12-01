import 'server-only';
import { generateText } from 'ai';
import type { NoteWriter } from './pro';

/** Asks the gateway model for the week's note. Costs money: reached only through writeWeekNote, behind LOOP_HOME_NOTE_MODEL=on. */
export const gatewayNote: NoteWriter = async ({ instructions, prompt, model }) => {
  const { text } = await generateText({ model, instructions, prompt, maxRetries: 1, maxOutputTokens: 300, abortSignal: AbortSignal.timeout(30000) });
  return text;
};
