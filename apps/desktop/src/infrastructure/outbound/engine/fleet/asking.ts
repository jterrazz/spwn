import type { Call } from '../../../../application/fleet/model.ts';
import { list } from '../../../../application/fleet/viewed.ts';

// value: one asking of the engine an act is: the call by its name, the input its contract declares and nothing else,
// value: what it is made on, which the engine places in the input its declaration names and which is therefore never
// value: written in the input too, the word its contract takes, and what the live line names once it ran; `whole` is
// value: the sentence the live line says instead, for an act whose target is not what changed.
export type Asking = {
    readonly call: string;
    readonly input: Readonly<Record<string, string>>;
    // value: the inputs that hold more than one value, each a list.
    readonly lists?: Readonly<Record<string, readonly string[]>>;
    readonly said: string;
    // value: beside a yes, the text its question had typed, which the process alone checks.
    readonly checked?: boolean;
    readonly whole?: string;
    readonly target: string;
    readonly word: 'none' | 'typed' | 'yes';
};

// invariant: a form is carried only when the window gave every input it names, each with a value, and no other: an
// input the mapping does not read is never dropped in silence, the form is not carried.
export function given(call: Call, keys: readonly string[], may: readonly string[] = []): boolean {
    const held = Object.keys(call.inputs);
    return (
        keys.every(
            (key) => list(call, key).length > 0 && list(call, key).every((one) => one !== ''),
        ) && held.every((key) => keys.includes(key) || may.includes(key))
    );
}

// value: an act made on one thing, named once as its target.
export function on(
    call: string,
    target: string,
    word: Asking['word'],
    input: Asking['input'] = {},
): readonly Asking[] {
    return [{ call, input, said: target, target, word }];
}

// value: an act made on this Mac itself, with the sentence it ends in.
export function whole(
    ends: string,
    call: string,
    word: Asking['word'],
    input: Asking['input'] = {},
): readonly Asking[] {
    return on(call, 'This Mac', word, input).map((one) => ({ ...one, whole: ends }));
}
