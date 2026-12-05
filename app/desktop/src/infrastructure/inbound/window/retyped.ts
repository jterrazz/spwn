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

// invariant: a refusal drawn in the sheet it answers is said as a sentence: its first letter raised, and never ending
// invariant: on what was typed there, which a person reads as what the field held (plan amendment 135, N5).
export function sentence(why: string, values: Readonly<Record<string, string>>): string {
    const typed = Object.values(values).find((value) => value !== '' && why.endsWith(`: ${value}`));
    const bare = typed === undefined ? why : why.slice(0, why.length - typed.length - 2);
    return `${bare.charAt(0).toUpperCase()}${bare.slice(1)}`;
}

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
    const values = { [action.asks.input]: confirmed.name, ...confirmed.also };
    return {
        values,
        why: sentence(outcome.why, values),
        ...('field' in outcome ? { field: outcome.field } : {}),
    };
}
