import type { Context } from '../../kernel/confirmation/context.ts';
import type { Hypervisor as Contract } from './contract/hypervisor.ts';
import type { Technology } from './internal/application/gateway/technology.ts';
import { Hypervisor } from './internal/application/hypervisor.ts';
import type { Given } from './internal/infrastructure/tart/own.ts';
import { owned } from './internal/infrastructure/tart/owned.ts';
import { pinned } from './internal/infrastructure/tart/place.ts';

export type { Given } from './internal/infrastructure/tart/own.ts';

export function over(technology: Technology): Contract {
    return new Hypervisor(technology);
}

// invariant: the guests of the engine, run by its own `tart`, placed from the release this build pins alone.
export async function tart(context: Context, given: Given): Promise<Contract> {
    return over(await owned(context, given, pinned));
}
