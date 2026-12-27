import type { Tone } from '@spwn/components/graphite';

// value: a state as a row of the page says it: its tone, its word, and what to do or know of it.
export type Seen = { readonly does?: string; readonly tone: Tone; readonly word: string };

// value: the trust the engine read in its own copy of the hypervisor: one it would refuse says the engine's own repair
// value: (packages/core/machine/hypervisor/contract/modes.ts, `tartUntrusted`), which hypervisor.show does not carry; one not
// value: placed is no fault, since the engine places it by itself.
export const TRUSTS: Readonly<Record<string, Seen>> = {
    'not-placed': {
        does: 'Spwn places it when a machine needs it, once any running machine stops.',
        tone: 'off',
        word: 'Not placed yet',
    },
    trusted: { tone: 'ok', word: 'Trusted' },
    untrusted: {
        does: "Machines cannot run. Move the tart folder out of Spwn's data folder, then ask again.",
        tone: 'bad',
        word: 'Not trusted',
    },
};
