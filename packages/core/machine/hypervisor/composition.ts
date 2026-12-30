import { bind, isPlanning } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { held } from '../../kernel/failure/failure.ts';
import type { Hypervisor as Contract } from './contract/hypervisor.ts';
import { tartHeld, tartMissing } from './contract/modes.ts';
import { show } from './contract/show.ts';
import type { Asking } from './internal/application/bounded.ts';
import type { Technology } from './internal/application/gateway/technology.ts';
import { Hypervisor } from './internal/application/hypervisor.ts';
import { onLoan } from './internal/application/lent.ts';
import { gone, place } from './internal/infrastructure/tart/installed.ts';
import { own } from './internal/infrastructure/tart/own.ts';
import type { Given } from './internal/infrastructure/tart/own.ts';
import { owned } from './internal/infrastructure/tart/owned.ts';
import { pinned } from './internal/infrastructure/tart/place.ts';
import { shown } from './internal/infrastructure/tart/shown.ts';
import type { Reading } from './internal/infrastructure/tart/shown.ts';

export { standing } from './internal/infrastructure/tart/standing.ts';
export type { Given } from './internal/infrastructure/tart/own.ts';
export type { Reading } from './internal/infrastructure/tart/shown.ts';

type Timing = {
    readonly asking?: Asking | undefined;
    readonly now?: () => number;
};

export function over(technology: Technology, { asking, now = Date.now }: Timing = {}): Contract {
    return new Hypervisor(onLoan(technology), now, asking);
}

// invariant: the guests of the engine, run by its own `tart`, placed from the release this build pins alone.
export async function tart(context: Context, given: Given): Promise<Contract> {
    return over(await owned(context, given, pinned), { now: given.hosting.now });
}

// value: what the engine's own `tart` is opened with: as `Given`, the door of its folder of data opened by its path
// when the hypervisor is.
export type Opening = Omit<Given, 'files'> & {
    readonly folder: (root: string) => Promise<Given['files']>;
};

// value: what opens the engine's own hypervisor, and whether it is placing its `tart` now, told without waiting for it.
export type Opener = ((context: Context) => Promise<Contract>) & {
    readonly placing: (context: Context) => Promise<boolean>;
};

// invariant: the engine's own hypervisor is opened once, at the first call that needs it, on the engine's folder of
// data and its own `tart`; a hypervisor that could not be opened is asked again at the next call. One whose program is
// gone since is opened again, once for all who ask, who wait for it until it is open, and only one that opens takes its place.
export function opener(given: Opening): Opener {
    const { data, hosting, installs, runner } = given;
    let pending = 0;
    const opened = async (context: Context): Promise<Contract> => {
        pending += 1;
        try {
            const files = await given.folder(data);
            return await tart(context, { data, files, hosting, installs, runner });
        } finally {
            pending -= 1;
        }
    };
    let opening: Promise<Contract> | undefined;
    let again: Promise<Contract> | undefined;
    const reopened = async (context: Context): Promise<Contract> => {
        try {
            return await opened(context);
        } finally {
            again = undefined;
        }
    };
    const open = async (context: Context): Promise<Contract> => {
        if (isPlanning(context)) {
            return over(
                await own(context, { ...given, files: await given.folder(given.data) }),
                { now: hosting.now },
            );
        }
        opening ??= opened(context);
        const current = opening;
        try {
            await current;
        } catch (error) {
            opening = undefined;
            throw error;
        }
        const lost = await gone(context, installs, hosting.on, place(data));
        if (opening === current && (lost || again !== undefined)) {
            again ??= reopened(context);
            const fresh = await again;
            opening = Promise.resolve(fresh);
        }
        return await opening;
    };
    const placing = async (context: Context): Promise<boolean> =>
        pending > 0 &&
        hosting.on === 'darwin' &&
        (await gone(context, installs, hosting.on, place(data)));
    return Object.assign(open, { placing });
}

// value: why the machines cannot be read when the engine's own `tart` is not placed, and how it is brought back, from
// what refused their list; none for any other refusal.
export function unplaced(error: unknown): string | undefined {
    for (let at = held(error); at !== undefined; at = held(at.unwrap())) {
        if (at.mode.code === tartMissing.code || at.mode.code === tartHeld.code) {
            return `${at.mode.when}: ${at.repair}`;
        }
    }
    return undefined;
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
