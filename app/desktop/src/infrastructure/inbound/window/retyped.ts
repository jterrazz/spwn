import type { Action } from '@spwn/core/extension/display';

import type { Acted, Confirmed } from '../../../application/gateway/engine.ts';

/**
 * A sheet asked again after the engine refused what it was answered: the `values` typed in it, by input, the
 * refusal's sentence, and the `field` it names, when one.
 */
export type Retyped = {
    readonly field?: string;
    readonly values: Readonly<Record<string, string>>;
    readonly why: string;
};

// invariant: only a sheet that typed what its call is made with is asked again: a call made on nothing named, whose
// invariant: name and further fields were typed; a yes, or a name typed to confirm a thing named, is not (plan
// invariant: amendment 135, N6). What it held is kept by the input of each field.
export function retypedOf(
    action: Extract<Action, { readonly kind: 'call' }>,
    confirmed: Confirmed,
    outcome: Acted,
): Retyped | undefined {
    if (
        outcome.state !== 'refused' ||
        confirmed.kind !== 'name' ||
        action.target !== undefined ||
        action.asks.kind !== 'name'
    ) {
        return undefined;
    }
    return {
        values: { ...confirmed.also, [action.asks.input]: confirmed.name },
        why: outcome.why,
        ...('field' in outcome ? { field: outcome.field } : {}),
    };
}
