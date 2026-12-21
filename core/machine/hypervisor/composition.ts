import { bind, isPlanning } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { held } from '../../kernel/failure/failure.ts';
import type { Hypervisor as Contract } from './contract/hypervisor.ts';
import { tartMissing } from './contract/modes.ts';
import { show } from './contract/show.ts';
import type { Technology } from './internal/application/gateway/technology.ts';
import { Hypervisor } from './internal/application/hypervisor.ts';
import { own } from './internal/infrastructure/tart/own.ts';
import type { Given } from './internal/infrastructure/tart/own.ts';
import { owned } from './internal/infrastructure/tart/owned.ts';
import { outstanding } from './internal/infrastructure/tart/pending.ts';
import { pinned } from './internal/infrastructure/tart/place.ts';
import { shown } from './internal/infrastructure/tart/shown.ts';
import type { Reading } from './internal/infrastructure/tart/shown.ts';

export type { Given } from './internal/infrastructure/tart/own.ts';
export type { Reading } from './internal/infrastructure/tart/shown.ts';

export function over(technology: Technology): Contract {
    return new Hypervisor(technology);
}

// invariant: the guests of the engine, run by its own `tart`, placed from the release this build pins alone.
export async function tart(context: Context, given: Given): Promise<Contract> {
    return over(await owned(context, given, pinned));
}

// value: what the engine's own `tart` is opened with: as `Given`, the door of its folder of data opened by its path
// when the hypervisor is.
export type Opening = Omit<Given, 'files'> & {
    readonly folder: (root: string) => Promise<Given['files']>;
};

// invariant: startup can report interrupted boots without placing Tart or dispatching any command.
export async function interrupted(
    context: Context,
    given: Pick<Opening, 'data' | 'folder'>,
): Promise<readonly string[]> {
    return await outstanding(context, await given.folder(given.data));
}

// invariant: the engine's own hypervisor is opened once, at the first call that needs it, on the engine's folder of
// data and its own `tart`; a hypervisor that could not be opened is asked again at the next call.
export function opener(given: Opening): (context: Context) => Promise<Contract> {
    let opening: Promise<Contract> | undefined;
    return async (context) => {
        if (isPlanning(context)) {
            return over(await own(context, { ...given, files: await given.folder(given.data) }));
        }
        opening ??= (async () =>
            await tart(context, {
                data: given.data,
                files: await given.folder(given.data),
                hosting: given.hosting,
                installs: given.installs,
                runner: given.runner,
            }))();
        try {
            return await opening;
        } catch (error) {
            opening = undefined;
            throw error;
        }
    };
}

// invariant: a host where the engine's own `tart` is not placed, any system but macOS (`owned`), runs no machine of its
// own, so it names none; any other refusal of the names is said.
export function noneUnplaced(error: unknown): readonly string[] {
    for (let at = held(error); at !== undefined; at = held(at.unwrap())) {
        if (at.mode.code === tartMissing.code) {
            return [];
        }
    }
    throw error;
}

// value: what the brick's one call reads the engine's own copy through: its folder of data, its system and its host.
export type Shows = Pick<Given, 'data' | 'hosting' | 'installs'> & {
    readonly folder: (root: string) => Promise<Reading['files']>;
};

// invariant: nothing is placed, swept or run to answer it; the copy is read again at each ask.
export function showing(given: Shows): readonly Handler[] {
    const reading = async (): Promise<Reading> => ({
        data: given.data,
        files: await given.folder(given.data),
        installs: given.installs,
        on: given.hosting.on,
    });
    return [bind(show, async (context) => await shown(context, reading))];
}
