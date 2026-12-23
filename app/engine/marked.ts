import type { FailureError } from '@spwn/core/kernel/failure/failure';

import { about } from './opening.ts';

// value: the lock of the place as its holder marks it: the text it writes in it, or the sentence for why not.
export type Marking = { readonly mark: (text: string) => Promise<string | undefined> };

// invariant: the mark of the lock is the engine's pid on one line, which a second engine refused the lock tells.
export async function marked(lock: Marking, pid: number): Promise<string | undefined> {
    return await lock.mark(`${String(pid)}\n`);
}

// invariant: a start its memory refused, once the lock is held, leaves that refusal as the mark of the lock: one line
// invariant: of JSON, the pid of the engine that wrote it, the code of its mode, what happened, its subject
// invariant: with its cause and its repair, so the app that started it reads which refusal it is by its code, never by its words (plan
// invariant: amendment 178). It is no pid a second engine tells, and the next engine that takes the lock blanks it; a
// invariant: mark the system refuses is lost, and the refusal stands as it was. Every other refusal leaves the lock as
// invariant: it was.
export async function refusedIn(
    lock: Marking,
    pid: number,
    refused: FailureError | undefined,
): Promise<FailureError | undefined> {
    if (refused !== undefined) {
        const { code, repair, when } = refused.mode;
        const told = { code, repair, subject: about(refused), when };
        await lock.mark(`${JSON.stringify({ pid, refused: told })}\n`);
    }
    return refused;
}
