import 'server-only';
import { generateText } from 'ai';
import type { ModelCall } from './intent-reader';

/** Asks the gateway model to read a want's line. Costs money: reached only through readIntentLine, behind INTENT_READER_MODEL=on. */
export const gatewayReader: ModelCall = async ({ instructions, prompt, model }) => {
  const { text } = await generateText({ model, instructions, prompt, maxRetries: 0, maxOutputTokens: 200, abortSignal: AbortSignal.timeout(4000) });
  return text;
};

/** Asks the gateway model for a club's This or that questions (openspec club-games-nyt, D7). Costs money: reached only behind GAME_QUESTION_MODEL=on, once a club a night. */
export const gatewayQuestionWriter: ModelCall = async ({ instructions, prompt, model }) => {
  const { text } = await generateText({ model, instructions, prompt, maxRetries: 0, maxOutputTokens: 400, abortSignal: AbortSignal.timeout(8000) });
  return text;
};

/** Asks the gateway model to read a feed event (openspec events-across-cornell, design D3). Costs money: reached only behind EVENT_READER_MODEL=on. */
export const gatewayEventReader: ModelCall = async ({ instructions, prompt, model }) => {
  const { text } = await generateText({ model, instructions, prompt, maxRetries: 0, maxOutputTokens: 400, abortSignal: AbortSignal.timeout(6000) });
  return text;
};
