import type { Context } from '../../../../kernel/confirmation/context.ts';
import { changed } from '../../../../kernel/confirmation/known.ts';
import { held as failure } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import type { Mode } from '../../../../kernel/failure/mode.ts';
import { became, several } from '../../../../kernel/failure/several.ts';
import { cancelled, cancelledLeft } from '../../contract/cancelled.ts';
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
import { halted } from './halted.ts';

// value: the words of a build, as Go's `strings.Fields` splits them.
export function fieldsOf(words: string): readonly string[] {
    return words.split(/\s+/u).filter((word) => word !== '');
}

// value: the refusals of this brick, said as they are.
const own: readonly Mode[] = [
    changed,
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
    cancelled,
    cancelledLeft,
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

// value: a call for several images: what it does to one, the names it goes through in order, the ones made so far, and
// whether it was asked them by name.
export type Every = {
    readonly done: 'built' | 'updated';
    readonly named?: boolean;
    readonly made: readonly string[];
    readonly names: readonly string[];
};

// invariant: a bare call tries every image before it fails, so one image that needs its owner never holds back the
// others, and says every one it could not make beside the ones it made. One its caller ended stops there and says the
// ones it never tried too. One asked by name stops at the first it could not make, and only its cancel says what became
// of the others.
export class Bare {
    readonly #context: Context;
    readonly #every: Every | undefined;
    readonly #missed: { readonly error: unknown; readonly name: string }[] = [];

    constructor(context: Context, every: Every | undefined) {
        this.#context = context;
        this.#every = every;
    }

    async tried(name: string, act: () => Promise<void>): Promise<void> {
        try {
            await act();
        } catch (error) {
            if (
                this.#every === undefined ||
                (this.#every.named === true && !halted(this.#context))
            ) {
                throw error;
            }
            this.#missed.push({ error, name });
            if (this.#context.signal.aborted) {
                const { names } = this.#every;
                this.ended(names.slice(names.indexOf(name) + 1));
            }
        }
    }

    ended(untried: readonly string[] = []): void {
        const [first, ...more] = this.#missed;
        if (first === undefined || this.#every === undefined) {
            return;
        }
        const { done, made } = this.#every;
        if (more.length + made.length + untried.length === 0) {
            throw first.error;
        }
        const subject = became(
            [made, done],
            [this.#missed.map((one) => one.name), `not ${done}`],
            [untried, 'not tried'],
        );
        throw several(
            this.#missed.map((one) => from(one.error)),
            subject,
        );
    }
}
