import { badValue, unknownSetting } from '../../contract/errors.ts';

// value: a setting as an entry of the store declares it. No listed value means any value.
export type Declared = { readonly name: string; readonly values: readonly string[] };

const name = /^[a-z0-9][a-z0-9-]{0,62}$/u;

export function named(raw: string): string {
    if (!name.test(raw)) {
        throw unknownSetting.of(raw);
    }
    return raw;
}

// invariant: a setting that lists its values takes no other.
export function accept(declared: Declared, value: string): void {
    if (declared.values.length > 0 && !declared.values.includes(value)) {
        throw badValue.of(`${declared.name}=${value}`);
    }
}

// invariant: a setting with steps says each, in the order they ran; one with none says only what became of its
// value.

export function effect(did: readonly string[], otherwise: string): string {
    return did.length === 0 ? otherwise : did.join(', then ');
}
