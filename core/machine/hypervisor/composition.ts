import { bind } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Hypervisor as Contract } from './contract/hypervisor.ts';
import { show } from './contract/show.ts';
import type { Technology } from './internal/application/gateway/technology.ts';
import { Hypervisor } from './internal/application/hypervisor.ts';
import type { Given } from './internal/infrastructure/tart/own.ts';
import { owned } from './internal/infrastructure/tart/owned.ts';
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
