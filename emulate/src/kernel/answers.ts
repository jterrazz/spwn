import { RefusalError } from '../fs/refusal.ts';
import { RefusedError } from '../refused.ts';
import { proven } from './branches.ts';
import type { Branching } from './branches.ts';
import type { Numbers } from './numbers.ts';

export type Answer<Value> = { readonly errno: number } | { readonly value: Value };

// value: how the kernel tells a verb's end: the value it gave, or the number its system gives the refusal, each through
// the branch of the verb it came by.
export interface Answers {
    readonly answered: <Value>(verb: string, call: () => Value) => Promise<Answer<Value>>;
    readonly carried: <Value>(call: () => Value) => Promise<Answer<Value>>;
    readonly done: (verb: string, call: () => void) => Promise<Answer<undefined>>;
}

// invariant: the door's carriage, `carried` and `load`, answers what the door is and not what the files are, so it comes
// through no branch: every case's grounding loads the door by them on both kernels. The process verbs come by
// `carried` too: their branches are `processBranches`, each taken by a kernel case on both kernels.

// invariant: what the emulated kernel does not hold yet is refused, never answered: the peer of a connection and the
// stream a process is held by have no case yet, and an answer nobody proved is no answer.
export function unheld(verb: string): never {
    throw new RefusedError(
        `nobody has proven what ${verb} answers on the emulated kernel yet: add a case`,
    );
}

// invariant: every answer comes through a named branch of its verb, `<verb>/<errno>` for a refusal and `<verb>/<tag>`
// for a value, the tag the verb named or `done`; a branch no kernel case names on this kernel is refused with its
// sentence, never answered.
function branched(branching: Branching, verb: string, errno: string | undefined): void {
    const branch = `${verb}/${errno ?? branching.tag ?? 'done'}`;
    branching.tag = undefined;
    if (!(proven[branch] ?? []).includes(branching.kernel)) {
        throw new RefusedError(
            `nobody has proven what ${verb} answers on ${branching.kernel} here (${branch}): add a kernel case`,
        );
    }
    branching.taken.push(branch);
}

// invariant: a refusal is the number its system gives it, and a code no system numbers, as the runtime throws one, is
// numbered below zero as the real kernel numbers it, in the order it first came.
export function answersOf(numbers: Numbers, thrown: string[], branching: Branching): Answers {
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

    async function answered<Value>(verb: string, call: () => Value): Promise<Answer<Value>> {
        branching.tag = undefined;
        try {
            const value = call();
            branched(branching, verb, undefined);
            return await Promise.resolve({ value });
        } catch (error) {
            const errno = numbered(error);
            branched(branching, verb, error instanceof RefusalError ? error.errno : undefined);
            return await Promise.resolve({ errno });
        }
    }

    async function done(verb: string, call: () => void): Promise<Answer<undefined>> {
        const told = await answered(verb, call);
        return 'errno' in told ? told : { value: undefined };
    }

    async function carried<Value>(call: () => Value): Promise<Answer<Value>> {
        try {
            return await Promise.resolve({ value: call() });
        } catch (error) {
            return await Promise.resolve({ errno: numbered(error) });
        }
    }

    return { answered, carried, done };
}
