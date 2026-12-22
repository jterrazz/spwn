import type { InputOf, Reads } from '../../../kernel/call/call.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import type { Carried } from '../../../kernel/schema/schema.ts';
import { noMachine, unreachable } from '../../host/host.ts';
import { noExtension } from './extensions.ts';
import { unnamed } from './switches.ts';

// value: every choice that bears on an extension of a machine, `on` or `off` each: the machine's own (`switch`), the one
// of this Mac and its machines (`mac`), the one of every machine of this engine (`all`), each left out when none was
// made, and the default beneath them.
const choices = wire.document('Choices', {
    switch: wire.sometimes(wire.text()),
    mac: wire.sometimes(wire.text()),
    all: wire.sometimes(wire.text()),
    default: wire.text(),
});

export type Choices = Carried<typeof choices>;

const sentences = wire.list(wire.text());

// value: one extension as it stands on a machine: `on`, `off`, `absent` where it does not run on that kind of machine,
// or `unread`; what decided it, `file`, `switch`, `mac`, `all` or `default`, and what turning it off here would do,
// neither when it is absent or unread; the choices beneath the file; and why it, or one of them, is unread.
const standing = wire.document('Standing', {
    name: wire.text(),
    state: wire.text(),
    from: wire.sometimes(wire.text()),
    says: wire.sometimes(wire.text()),
    choices: wire.sometimes(choices),
    off: wire.sometimes(sentences),
});

export type Standing = Carried<typeof standing>;

// value: the extensions of a machine: whether it is stopped, so one that is on runs only once it starts; the file it
// follows; and each line of that file that names no extension of this build.
const states = wire.document('Standings', {
    machine: wire.text(),
    stopped: wire.bool(),
    file: wire.text(),
    unread: wire.list(wire.text()),
    extensions: wire.list(standing),
});

const stateInput = {
    extension: {
        help: 'the name of one extension, as extensions list says it; every extension when none is named',
        how: 'argument-optional',
    },
    machine: { help: 'the machine to read', how: 'flag', short: 'm' },
} as const;

export type StateInput = InputOf<typeof stateInput>;

export type Standings = Carried<typeof states>;

export const state: Reads<typeof stateInput, Standings> = {
    answers: states,
    errors: [noExtension, unnamed, noMachine, unreachable],
    example: 'extensions state --machine linux-dev',
    inputs: stateInput,
    mark: 'reads',
    name: 'extensions.state',
    summary:
        'Say which extensions are on for one machine, what decided it, and what turning each off there would do.',
};
