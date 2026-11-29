import type { Target } from '@jterrazz/station-api';

import { addressOf, targetOf } from './machines';
import type { Found } from './machines';

// invariant: the one place a sign-in call names its machine. A call about a VM names it in `Machine` to this Mac's
// invariant: engine by its address, so the engine knows which Mac's VM it is; a Mac is reached by its target, this Mac
// invariant: by neither.
export type Aimed<I> = { input: I; target: Target | undefined };

export function aimed<I extends object>(found: Found, input: I): Aimed<I> {
    if (found.vm === undefined) {
        return { input, target: targetOf(found) };
    }
    return { input: { ...input, Machine: addressOf(found) }, target: undefined };
}
