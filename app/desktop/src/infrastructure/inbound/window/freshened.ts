import type { Freshened, Shell } from '../../../application/gateway/shell.ts';
import type { Work } from '../../../application/gateway/work.ts';

/** The owner's yes to a fresh memory, handed on, and what it became told back to `said` once the shell answered. */
export type Freshen = (said: (done: Freshened) => void) => void;

// invariant: the yes is handed to the shell's `fresh` in the work the composition holds, so its answer is awaited
// invariant: there; a shell that sets no memory aside offers none (plan amendment 178).
export function freshening(fresh: Shell['fresh'], work: Work): Freshen | undefined {
    if (fresh === undefined) {
        return undefined;
    }
    return (said) => {
        work.begin(async () => {
            said(await fresh());
        });
    };
}
