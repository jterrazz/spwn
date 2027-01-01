import type { Acts, InputOf, Reads } from '../../../kernel/call/call.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { badWake, hostFailed, noMac, unaddressed } from './modes.ts';

// value: a paired Mac, by the name this Mac's book gave it.
const macInput = {
    mac: {
        help: 'a paired Mac at preboot with a known address. The separate preboot host key is accepted on first use. Current pairings supply no address',
        how: 'argument',
    },
} as const;

// value: a wake of a paired Mac: whether to be told once it answers again, and whether to send no packet at all.
const wakeInput = {
    mac: {
        help: 'a paired Mac with a wake address and sender. Current pairings supply neither',
        how: 'argument',
    },
    tell: {
        help: 'notify once if the engine answers again. Current pairings cannot detect a return',
        how: 'switch',
    },
    'no-packet': {
        help: 'send nothing. Requires --tell and a provider that can detect the return',
        how: 'switch',
    },
} as const;

export type MacInput = InputOf<typeof macInput>;
export type WakeInput = InputOf<typeof wakeInput>;

// value: how the owner's own ssh reaches a paired Mac that waits for its disk's password: its name, its address on the
// local network, and the file of known hosts its pre-boot host key is kept in, apart from any other.
export type Unlocking = { readonly address: string; readonly known: string; readonly mac: string };

const unlocking = wire.document('Unlocking', {
    mac: wire.text(),
    address: wire.text(),
    known: wire.text(),
});

// value: what a wake did: the Mac, whether its packet was sent, and whether the owner will be told it answers again.
export type Woken = { readonly mac: string; readonly sent: boolean; readonly told: boolean };

const woken = wire.document('Woken', { mac: wire.text(), sent: wire.bool(), told: wire.bool() });

export const unlock: Reads<typeof macInput, Unlocking> = {
    answers: unlocking,
    errors: [noMac, unaddressed, hostFailed],
    example: 'machines unlock mini',
    inputs: macInput,
    mark: 'reads',
    name: 'machines.unlock',
    scope: 'never',
    summary:
        "Not available yet: reach a paired Mac that waits for its disk's password after a power cut, so you type it into the Mac's own prompt.",
};

export const wake: Acts<typeof wakeInput, Woken> = {
    answers: woken,
    errors: [badWake, noMac, unaddressed, hostFailed],
    example: 'machines wake mini --tell',
    inputs: wakeInput,
    mark: 'acts',
    name: 'machines.wake',
    scope: 'never',
    summary:
        'Not available yet: wake a sleeping paired Mac over the local network; with --tell, be told the moment it answers again.',
};
