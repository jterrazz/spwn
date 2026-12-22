import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../../kernel/failure/failure.ts';
import { tartMissing, tartUntrusted, unplaced } from '../../../contract/modes.ts';
import { find, place } from './installed.ts';
import type { Given } from './own.ts';

// value: why the engine's own `tart` runs no machine: its name and its state, the failure behind it, and its repair.
export type Broken = { readonly repair: string; readonly says: string; readonly why: unknown };

// value: the state of a `tart` one of its own failures speaks of, none for any other failure. One refused with a cause
// is one that could not be read.
function stateOf(error: FailureError): string | undefined {
    switch (error.mode.code) {
        case tartMissing.code:
        case unplaced.code: {
            return 'is missing';
        }
        case tartUntrusted.code: {
            return error.unwrap() === undefined ? 'is not trusted' : 'cannot be read';
        }
        default: {
            return undefined;
        }
    }
}

// value: what the first of its own failures in a refusal says of the `tart`; none when the refusal holds none.
function toldOf(refused: unknown): Broken | undefined {
    let told: Broken | undefined;
    for (let at = held(refused); at !== undefined; at = held(at.unwrap())) {
        const state = stateOf(at);
        if (state !== undefined) {
            told ??= {
                repair: at.repair,
                says: `tart, the program that runs the machines, ${state}`,
                why: at,
            };
        }
    }
    return told;
}

type Placed = Pick<Given, 'data' | 'hosting' | 'installs'>;

// value: why the copy at its place would not be run, none when it would.
async function faultOf(context: Context, { data, hosting, installs }: Placed): Promise<unknown> {
    let fault: unknown;
    try {
        await find(context, installs, hosting.on, place(data));
    } catch (error) {
        fault = error;
    }
    return fault;
}

// invariant: nothing is placed, swept or run to tell it. With no refusal handed the copy is looked for at its place; its
// sum is left to the run that listed the machines just before.
export function standing(
    given: Placed,
): (context: Context, refused?: unknown) => Promise<Broken | undefined> {
    return async (context, refused) => {
        const why = refused ?? (await faultOf(context, given));
        return toldOf(why);
    };
}
