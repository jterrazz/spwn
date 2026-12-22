import type { Meta } from '../call/meta.ts';
import { undoneOf } from '../call/undone.ts';
import type { FailureError } from '../failure/failure.ts';

// value: one answer of a command: the document a call answered, under the name of that call; or the words of the
// machinery itself, the help of a command or the list of every command, which no call answers. `undone` is the failure
// thrown once the answer is handed over: machines of a call for several that the answer says are not done.
export type Answer = {
    readonly call: string;
    readonly document: unknown;
    readonly undone?: FailureError;
    readonly words: string;
};

// invariant: an answer is handed over whole before the failure of the machines it did not do is thrown.
export function answered(meta: Meta, document: unknown, each: (answer: Answer) => void): void {
    const undone = undoneOf(meta.undone, document);
    const answer = { call: meta.name, document, words: '' };
    if (undone === undefined) {
        each(answer);
        return;
    }
    each({ ...answer, undone });
    throw undone;
}
