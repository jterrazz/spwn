import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Installs, Runner } from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { tartUntrusted } from '../../../contract/modes.ts';
import { home } from './home.ts';
import { find, place, sealed } from './installed.ts';
import { Runs } from './run.ts';
import type { Hosting } from './run.ts';
import { Tart } from './tart.ts';

export type { Hosting } from './run.ts';

// value: what the engine's own `tart` is composed of: its folder of data, the door of that folder, the system it runs
// on, the door of installs it is read through, and the runner it is run by.
export type Given = {
    readonly data: string;
    readonly files: Files;
    readonly hosting: Hosting;
    readonly installs: Installs;
    readonly runner: Runner;
};

// value: the guests kept in the folder of machines of the engine's folder of data, run by the `tart` at binary, an
// absolute path a proof names.
export function createTart(runner: Runner, data: string, binary: string, hosting: Hosting): Tart {
    const folder = home(data);
    if (!binary.startsWith('/')) {
        throw tartUntrusted.of(`${binary}: not an absolute path`);
    }
    return new Tart(new Runs(runner, folder, binary, hosting), data);
}

// invariant: one sum of the program is taken at a time, and a run waits for one begun after it asked, so no run is held to
// bytes read before it: the runs asked while a sum is taken share the next. A window asks as many runs as there are
// machines at once, and a sum for each read the program as many times over, together.
// A sum is of every run that waits for it, so the one that asked for it first and leaves never ends it for the others.
export function inTurn(take: (context: Context) => Promise<void>): typeof take {
    let taken: Promise<void> | undefined;
    let next: Promise<void> | undefined;
    const begun = async (context: Context): Promise<void> => {
        const mine = take({ signal: new AbortController().signal, values: context.values });
        taken = mine;
        try {
            await mine;
        } finally {
            taken = taken === mine ? undefined : taken;
        }
    };
    const after = async (context: Context, before: Promise<void>): Promise<void> => {
        await before.catch(() => undefined);
        next = undefined;
        await begun(context);
    };
    return async (context) => {
        next ??= taken === undefined ? undefined : after(context, taken);
        await (next ?? begun(context));
    };
}

// value: the guests kept in the folder of machines of the engine's folder of data, run by the engine's own `tart`, read
// through installs at its place in that folder and held to the sum recorded beside it, and read again before each
// run; their configuration and consoles read through files, the door of that same folder.
export async function own(context: Context, given: Given): Promise<Tart> {
    const { data, files, hosting, installs, runner } = given;
    home(data);
    const at = place(data);
    const installed = await find(context, installs, hosting.on, at);
    await sealed(context, files);
    return createTart(runner, data, at, hosting)
        .reads(files)
        .holding({
            installed,
            installs,
            sealed: inTurn(async (asked) => {
                await sealed(asked, files);
            }),
        });
}
