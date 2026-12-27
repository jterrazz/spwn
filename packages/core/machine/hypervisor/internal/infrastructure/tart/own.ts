import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Installs, Runner } from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { tartUntrusted } from '../../../contract/modes.ts';
import { home } from './home.ts';
import { find, place } from './installed.ts';
import { Runs } from './run.ts';
import type { Hosting } from './run.ts';
import { sealing } from './sealing.ts';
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

// value: the guests kept in the folder of machines of the engine's folder of data, run by the engine's own `tart`, read
// through installs at its place in that folder and held to the sum recorded beside it, looked at again before each
// run and summed again when it changed (`sealing`); their configuration and consoles read through files, the door of that same folder.
export async function own(context: Context, given: Given): Promise<Tart> {
    const { data, files, hosting, installs, runner } = given;
    home(data);
    const at = place(data);
    const installed = await find(context, installs, hosting.on, at);
    const sealed = sealing(files, hosting.now);
    await sealed(context, installed);
    return createTart(runner, data, at, hosting)
        .reads(files)
        .holding({ installed, installs, sealed });
}
