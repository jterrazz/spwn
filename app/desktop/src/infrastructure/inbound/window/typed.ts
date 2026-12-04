/** One field a sheet asks to type: the input of the call it fills, its label, and the hint drawn while it is empty. */
export type Typed = {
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
// value: public key line its own Spwn shows, never a private key (plan amendment 128 (a)).
const ALSO: Readonly<Record<string, readonly Typed[]>> = {
    'devices.pair': [
        {
            hint: 'ssh-ed25519 or ecdsa-sha2-nistp256, then its base64',
            input: 'key',
            label: 'Its device key',
        },
    ],
};

/** The field of the name a call made on nothing named asks, under the input its button names. */
export function nameOf(call: string, input: string): Typed {
    return { input, ...(NAMES[call] ?? { hint: '', label: `The ${input}` }) };
}

/** The fields a call's sheet asks beside the name, in their order; none for most calls. */
export function alsoOf(call: string): readonly Typed[] {
    return ALSO[call] ?? [];
}
