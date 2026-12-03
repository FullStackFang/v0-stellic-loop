import 'server-only';
import { generateText } from 'ai';
import type { ModelCall } from './intent-reader';

/** Asks the gateway model to read a want's line. Costs money: reached only through readIntentLine, behind INTENT_READER_MODEL=on. */
export const gatewayReader: ModelCall = async ({ instructions, prompt, model }) => {
  const { text } = await generateText({ model, instructions, prompt, maxRetries: 0, maxOutputTokens: 200, abortSignal: AbortSignal.timeout(4000) });
  return text;
};
