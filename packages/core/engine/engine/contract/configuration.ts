import type { Reads } from '../../../kernel/call/call.ts';
import { wire } from '../../../kernel/schema/schema.ts';

// value: one key as anything outside the program may read it: a secret says that it is set, never what it is. The
// variable is the one the environment would set it by; the engine reads none, so it is always empty.
export type ShownKey = {
    readonly kind: string;
    readonly name: string;
    readonly secret: boolean;
    readonly summary: string;
    readonly value: string;
    readonly variable: string;
};

export type ShownSection = {
    readonly keys: readonly ShownKey[];
    readonly name: string;
    readonly summary: string;
};

// value: the configuration the program resolved when it composed: every section, in the order the program lists
// them, each key with the value it was given.
export type Configuration = { readonly sections: readonly ShownSection[] };

const key = wire.document('ConfigurationKey', {
    name: wire.text(),
    kind: wire.text(),
    value: wire.text(),
    variable: wire.text(),
    secret: wire.bool(),
    summary: wire.text(),
});

const section = wire.document('ConfigurationSection', {
    name: wire.text(),
    summary: wire.text(),
    keys: wire.list(key),
});

const configuration = wire.document('Configuration', { sections: wire.list(section) });

export const configurationOf: Reads<Readonly<Record<never, never>>, Configuration> = {
    answers: configuration,
    errors: [],
    example: 'configuration show',
    inputs: {},
    mark: 'reads',
    name: 'configuration.show',
    scope: 'never',
    summary:
        'Read how the program runs: every key each unit declares, and its value from its default or the file.',
};
