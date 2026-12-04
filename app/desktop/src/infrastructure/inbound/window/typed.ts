import type { Confirmed } from '../../../application/gateway/engine.ts';
import type { Calling } from './desk.ts';

/**
 * One field a sheet asks to type: the input of the call it fills, its label, and the hint drawn while it is empty; a
 * field that is `chosen` is picked of what the engine lists for it, and never typed.
 */
export type Typed = {
    readonly chosen?: true;
    readonly hint: string;
    readonly input: string;
    readonly label: string;
};

// value: the hint of a name the engine takes, as its refusal states the form.
const NAME_HINT = 'Small letters, digits and dashes, a letter first';

// value: the words of the name a call made on nothing named asks, by call; any other call is asked by its input.
const NAMES: Readonly<Record<string, Omit<Typed, 'input'>>> = {
    'devices.pair': { hint: NAME_HINT, label: "The other Mac's name" },
    'machines.create': { hint: NAME_HINT, label: "The new machine's name" },
};

// value: what a sheet asks to type beside the name, by call: Add a Mac pairs by the other Mac's device key, the
// value: public key line the program inside Spwn Next prints there when asked its devices key, named by its path in
// value: the app, since no program of that name stands on a PATH and the app's own is the window, of either form
// value: the engine pairs by, never a private key (plan amendments 128 (a), 134, 135 and QA-FIX-5's read finding 1).
// value: New machine is made of an image chosen of those the engine knows, as `machines create --image` asks (plan
// value: amendment 140 (a)).
const ALSO: Readonly<Record<string, readonly Typed[]>> = {
    'machines.create': [
        {
            chosen: true,
            hint: 'The images the engine knows, fetched first when this Mac does not hold one',
            input: 'image',
            label: 'Its image',
        },
    ],
    'devices.pair': [
        {
            hint: 'The line Spwn Next.app/Contents/Resources/bin/spwn-next devices key prints on that Mac, ecdsa-sha2-nistp256 or ssh-ed25519 then its base64',
            input: 'key',
            label: 'Its device key',
        },
    ],
};

/**
 * The fields a sheet asks, in their order: none for a yes; the name typed to confirm a call made on a thing named; or
 * the name a call made on nothing named asks, under its input, then what its call asks beside it.
 */
export function fieldsOf(action: Calling): readonly Typed[] {
    if (action.asks.kind !== 'name') {
        return [];
    }
    if (action.target !== undefined) {
        return [{ hint: action.target, input: '', label: 'The name, typed to confirm' }];
    }
    const { input } = action.asks;
    return [
        { input, ...(NAMES[action.call] ?? { hint: '', label: `The ${input}` }) },
        ...(ALSO[action.call] ?? []),
    ];
}

/** Whether every field a sheet asks holds something typed. */
export function filled(
    fields: readonly Typed[],
    values: Readonly<Record<string, string>>,
): boolean {
    return fields.every((each) => (values[each.input] ?? '') !== '');
}

/** What a sheet answers once pressed: a yes, or the name typed and, beside it, what its further fields hold. */
export function confirmedOf(
    fields: readonly Typed[],
    values: Readonly<Record<string, string>>,
): Confirmed {
    const [first, ...rest] = fields;
    if (first === undefined) {
        return { kind: 'yes' };
    }
    const name = values[first.input] ?? '';
    return rest.length === 0
        ? { kind: 'name', name }
        : {
              also: Object.fromEntries(rest.map((each) => [each.input, values[each.input] ?? ''])),
              kind: 'name',
              name,
          };
}
