import type { Declaration } from './declaration.ts';
import { decode, inputsOf } from './inputs.ts';
import type { InputOf, Inputs } from './inputs.ts';
import { badInput } from './meta.ts';
import type { Meta } from './meta.ts';

type Document = Readonly<Record<string, unknown>>;

// invariant: decode fills every declared input and nothing else, each with its declared kind.
function typed<I extends Inputs>(document: Document, inputs: I): document is InputOf<I> {
    return Object.keys(inputs).every((name) => name in document);
}

export function input<I extends Inputs>(
    d: { readonly inputs: I; readonly name: string },
    document: Document,
): InputOf<I> {
    if (!typed(document, d.inputs)) {
        throw badInput.of(d.name);
    }
    return document;
}

// value: what a declaration says of an input as it is sent, and `unread` for one that does not read as its document.
export function saysOf<I extends Inputs, Out, Said>(
    d: Declaration<I, Out>,
    says: (input: InputOf<I>) => Said,
    unread: Said,
): (raw: string) => Said {
    const [inputs] = inputsOf(d.inputs);
    return (raw) => {
        try {
            return says(input(d, decode(inputs, d.inputs, raw)));
        } catch {
            return unread;
        }
    };
}

// invariant: the handler listed under a declaration's name was bound from it, so it answers its document.
export function answered<I extends Inputs, Out>(
    _answer: unknown,
    _d: Declaration<I, Out>,
): _answer is Out {
    return true;
}

// value: what a declaration says of its call to a machine that asks it, of an input as it was sent.
export function scopeOf<I extends Inputs, Out>(d: Declaration<I, Out>): Pick<Meta, 'scope'> {
    const { scope } = d;
    if (scope === undefined || scope === 'never') {
        return scope === undefined ? {} : { scope };
    }
    const { explains = [], here, marked, needs, on = () => [], owner = () => false } = scope;
    return {
        scope: {
            explains,
            needs,
            on: saysOf(d, on, []),
            owner: saysOf(d, owner, true),
            spares: scope.spares ?? [],
            tells: (answer) => answered(answer, d) && scope.tells(answer),
            ...(here === undefined ? {} : { here: saysOf(d, here, true) }),
            ...(marked === undefined ? {} : { marked: saysOf(d, marked, '') }),
        },
    };
}
