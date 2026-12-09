import { validateSpace } from 'structured-context/api';
import type { ValidationInput } from 'structured-context-map-views';
import type { LiveSpace } from './live-spaces';

/**
 * Validate a space for the overlay. No judge is passed, so only expression rules run (AI-judged rules
 * would cost money and are not requested here).
 */
export async function validateForOverlay({ context, readResult }: LiveSpace): Promise<ValidationInput> {
  const { issues } = await validateSpace(context, { readResult });
  return { issues };
}
