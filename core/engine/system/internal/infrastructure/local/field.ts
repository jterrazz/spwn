import type { FieldDoor } from '../../../contract/field.ts';

// value: the field's verbs of the addon, as it answers them: 1 while a field could be shown, and a promise of the
// bytes typed, or the system's number below zero.
export type FieldVerbs = {
    readonly vaultField: (reason: string) => unknown;
    readonly vaultFieldAvailable: () => unknown;
};

// value: errSecDecode, what the field answers that the door did not answer as one.
const undecoded = -26_275;

// invariant: what the field is not known to answer is a refusal, and a verb that fails is one too, its words said to
// nobody: they could hold what was typed.
export function fieldOf(native: FieldVerbs): FieldDoor {
    return {
        available: async () => await Promise.resolve(native.vaultFieldAvailable() === 1),
        typed: async (reason) => {
            try {
                const told = await native.vaultField(reason);
                if (told instanceof Uint8Array) {
                    return { value: told };
                }
                return {
                    status:
                        typeof told === 'number' && Number.isInteger(told) && told < 0
                            ? told
                            : undecoded,
                };
            } catch {
                return { status: undecoded };
            }
        },
    };
}
