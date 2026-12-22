import type { InputOf, Reads } from '../../../kernel/call/call.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import type { Carried } from '../../../kernel/schema/schema.ts';
import { noMachine, unreachable } from '../../host/host.ts';
import { unnamed } from './switches.ts';

// value: one extension as it stands on a machine: `on`, `off`, `absent` where it does not run on that kind of machine,
// or `unread`; what decided it, `file`, `switch` or `default`, none when it is absent or unread; and why it is unread.
const standing = wire.document('Standing', {
    name: wire.text(),
    state: wire.text(),
    from: wire.sometimes(wire.text()),
    says: wire.sometimes(wire.text()),
});

export type Standing = Carried<typeof standing>;

const states = wire.document('Standings', {
    machine: wire.text(),
    file: wire.text(),
    extensions: wire.list(standing),
});

const stateInput = {
    machine: { help: 'the machine to read', how: 'flag', short: 'm' },
} as const;

export type StateInput = InputOf<typeof stateInput>;

export type Standings = Carried<typeof states>;

export const state: Reads<typeof stateInput, Standings> = {
    answers: states,
    errors: [unnamed, noMachine, unreachable],
    example: 'extensions state --machine linux-dev',
    inputs: stateInput,
    mark: 'reads',
    name: 'extensions.state',
    summary:
        'Say which extensions are on for one machine, and whether a file, your switch or the default decided it.',
};
