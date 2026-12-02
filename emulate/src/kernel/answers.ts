import { RefusalError } from '../fs/refusal.ts';
import { RefusedError } from '../refused.ts';
import type { Numbers } from './numbers.ts';

export type Answer<Value> = { readonly errno: number } | { readonly value: Value };

// value: how the kernel tells a verb's end: the value it gave, or the number its system gives the refusal.
export interface Answers {
    readonly answered: <Value>(call: () => Value) => Promise<Answer<Value>>;
    readonly done: (call: () => void) => Promise<Answer<undefined>>;
}

// invariant: what the emulated kernel does not hold yet is refused, never answered: the processes, the sockets and
// the stream a process is held by are EMULATE-PROCESS's, and an answer nobody proved is no answer.
export function unheld(verb: string): never {
    throw new RefusedError(
        `nobody has proven what ${verb} answers on the emulated kernel yet: it comes with EMULATE-PROCESS`,
    );
}

// invariant: a refusal is the number its system gives it, and a code no system numbers, as the runtime throws one, is
// numbered below zero as the real kernel numbers it, in the order it first came.
export function answersOf(numbers: Numbers, thrown: string[]): Answers {
    function numbered(error: unknown): number {
        if (!(error instanceof RefusalError)) {
            throw error;
        }
        const known = numbers[error.errno];
        if (typeof known === 'number') {
            return known;
        }
        if (!thrown.includes(error.errno)) {
            thrown.push(error.errno);
        }
        return -(thrown.indexOf(error.errno) + 1);
    }

    async function answered<Value>(call: () => Value): Promise<Answer<Value>> {
        try {
            return await Promise.resolve({ value: call() });
        } catch (error) {
            return await Promise.resolve({ errno: numbered(error) });
        }
    }

    async function done(call: () => void): Promise<Answer<undefined>> {
        const told = await answered(call);
        return 'errno' in told ? told : { value: undefined };
    }

    return { answered, done };
}
