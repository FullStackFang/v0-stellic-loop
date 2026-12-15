import { EmbaError } from '@/lib/emba/errors';
import { CampusError } from '@/lib/campus/errors';

// Many reads are allowed to fail without taking the page down: the page is drawn without that part. Before this, such a
// failure was dropped without a word, so a broken read looked the same as "nothing there" (a member shown the door of
// their own group, a paid plan shown as free) and nobody could tell which. A failure is now written to the server's
// log with the name of the read, where it is found beside the page's other errors. What the person sees is unchanged.

/** A refusal the code expects (no access, not found, a rule of the product) and the framework's own redirect and not-found: not failures. */
const expected = (error: unknown) => error instanceof EmbaError && error.code !== 'unavailable' || error instanceof CampusError
  || typeof (error as { digest?: unknown })?.digest === 'string' && /^(NEXT_|DYNAMIC_|BAILOUT_)/.test((error as { digest: string }).digest);

/** Writes a failure down under the name of what failed. Never throws: writing it down must not be what breaks the page. */
export function report(what: string, error: unknown): void {
  try { if (!expected(error)) console.error(`failed: ${what}`, error); } catch { /* the log itself failed: nothing more to do */ }
}

/** For `.catch`: writes the failure down under `what`, and answers `fallback` in its place. */
export function logged<T>(what: string, fallback: T): (error: unknown) => T {
  return error => { report(what, error); return fallback; };
}
