import { app } from '../../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../../kernel/failure/failure.ts';
import { tartHeld, tartMissing, tartUntrusted, unplaced } from '../../../contract/modes.ts';
import { find, place } from './installed.ts';
import type { Given } from './own.ts';
import { unheld } from './vacant.ts';

// value: why the engine's own `tart` runs no machine: its name and its state, the failure behind it, and its repair.
export type Broken = { readonly repair: string; readonly says: string; readonly why: unknown };

// value: the state of a `tart` one of its own failures speaks of, none for any other failure. One refused with a cause
// is one that could not be read.
function stateOf(error: FailureError): string | undefined {
    switch (error.mode.code) {
        case tartHeld.code: {
            return 'is missing, and waits for a machine to stop before it is placed again';
        }
        case tartMissing.code: {
            return 'is missing';
        }
        case unplaced.code: {
            return 'could not be put in place';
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

type Placed = Omit<Given, 'files'> & {
    readonly folder: (root: string) => Promise<Given['files']>;
};

// value: whether the engine is placing its `tart` now.
type Placer = { readonly placing: (context: Context) => Promise<boolean> };

// value: what the doctor asks of the `tart`: why it runs no machine, and what is said while the engine still places it.
type Standing = {
    readonly broken: (context: Context, refused?: unknown) => Promise<Broken | undefined>;
    readonly preparing: (context: Context) => Promise<string | undefined>;
};

// value: why the copy at its place would not be run, none when it would: on a Mac, one that is gone while a machine still
// runs waits for that machine.
async function faultOf(context: Context, given: Placed): Promise<unknown> {
    const { data, folder, hosting, installs, runner } = given;
    let fault: unknown;
    try {
        await find(context, installs, hosting.on, place(data));
    } catch (error) {
        fault = error;
    }
    if (hosting.on === 'darwin' && held(fault)?.mode.code === tartMissing.code) {
        try {
            await unheld(context, { data, files: await folder(data), runner });
        } catch (error) {
            fault = error;
        }
    }
    return fault;
}

// invariant: nothing is placed or swept to tell it, and no program but the one that lists the runs is run. With no refusal
// handed the copy is looked for at its place; its sum is left to the run that listed the machines just before.
export function standing(given: Placed, { placing }: Placer): Standing {
    return {
        broken: async (context, refused) => {
            const why = refused ?? (await faultOf(context, given));
            return toldOf(why);
        },
        preparing: async (context) =>
            (await placing(context))
                ? `${app} is still preparing Tart. Try again in a moment.`
                : undefined,
    };
}
