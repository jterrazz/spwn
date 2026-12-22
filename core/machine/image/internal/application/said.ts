import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import type { Mode } from '../../../../kernel/failure/mode.ts';
import { several } from '../../../../kernel/failure/several.ts';
import {
    buildFailed,
    buildLeft,
    hostFailed,
    nameHeld,
    noImage,
    noRecipe,
    noRoom,
    occupied,
    running,
    unpinned,
    unproved,
} from '../../contract/modes.ts';

// value: the words of a build, as Go's `strings.Fields` splits them.
export function fieldsOf(words: string): readonly string[] {
    return words.split(/\s+/u).filter((word) => word !== '');
}

// value: the refusals of this brick, said as they are.
const own: readonly Mode[] = [
    running,
    occupied,
    unproved,
    nameHeld,
    noImage,
    noRecipe,
    noRoom,
    unpinned,
    buildFailed,
    buildLeft,
];

// invariant: a refusal of this brick is said as it is; anything else is the host's failure, with its cause.
function said(name: string, error: unknown): FailureError {
    const known = failure(error);
    if (known !== undefined && own.some((mode) => mode.code === known.mode.code)) {
        return known;
    }
    return hostFailed.because(name, error);
}

// value: what a call of the host answers, or the failure it is said as.
export async function saying<T>(name: string, asked: Promise<T>): Promise<T> {
    try {
        return await asked;
    } catch (error) {
        throw said(name, error);
    }
}

// invariant: a bare call tries every image before it fails, so one image that needs its owner never holds back the
// others, and says every one it could not make beside the ones it made. A named one, or a call its caller ended, stops
// at once.
export class Bare {
    readonly #bare: boolean;
    readonly #context: Context;
    readonly #missed: { readonly error: unknown; readonly name: string }[] = [];

    constructor(context: Context, bare: boolean) {
        this.#bare = bare;
        this.#context = context;
    }

    async tried(name: string, act: () => Promise<void>): Promise<void> {
        try {
            await act();
        } catch (error) {
            if (!this.#bare || this.#context.signal.aborted) {
                throw error;
            }
            this.#missed.push({ error, name });
        }
    }

    ended(made: readonly string[], done: 'built' | 'updated'): void {
        const [first, ...more] = this.#missed;
        if (first === undefined) {
            return;
        }
        if (more.length === 0 && made.length === 0) {
            throw first.error;
        }
        const names = this.#missed.map((one) => one.name).join(', ');
        throw several(
            this.#missed.map((one) => from(one.error)),
            `${made.length === 0 ? '' : `${made.join(', ')} ${done}, `}${names} not ${done}`,
        );
    }
}
