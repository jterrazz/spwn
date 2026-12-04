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

// invariant: the brick's one call reads the engine's own copy where `reading` opens it, each time it is asked, and
// never opens the hypervisor: nothing is placed, swept or run to answer it.
export function shows(reading: (context: Context) => Promise<Reading>): readonly Handler[] {
    return [bind(show, async (context) => await shown(context, reading))];
}
