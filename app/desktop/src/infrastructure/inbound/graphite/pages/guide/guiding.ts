import type { Tone } from '@spwn/components/graphite';

import type { Ran } from '../../../../../application/fleet/gateway.ts';

// value: what a step says of itself: its tone and its words.
export type Said = readonly [tone: Tone, text: string];

// value: Local Network as the last try found it: let through, refused by macOS, or not known yet.
export type Found = 'allowed' | 'refused' | 'untried';

// value: the Guide as the app reads it now, each part in the words of the desktop's own steps: the check of this
// value: device, its chip when it was read; the hypervisor as the engine holds its copy, once it answered; the name
// value: proposed, then the one the engine kept; Local Network; the login item, `switched` when a press may turn it;
// value: Notifications, `asked` when macOS would still show its prompt; and the step that sets this account up for
// value: machines, only where the engine asks for it. `waits` says why a press is closed.
export type Walked = {
    readonly hypervisor?: { readonly name: string; readonly trust: string };
    readonly login: { readonly on: boolean; readonly said: Said; readonly switched: boolean };
    readonly mac: { readonly chip?: 'apple' | 'other'; readonly said: Said };
    readonly machines?: { readonly made: boolean; readonly said: Said };
    readonly name: string;
    readonly network: { readonly found: Found; readonly said: Said; readonly waits?: string };
    readonly notifications: {
        readonly asked: boolean;
        readonly said: Said;
        readonly waits?: string;
    };
};

// value: all the Guide is given, by the composition: the app it names, what it reads, followed, and each act of a
// value: step, which answers what it became. `finish` keeps that the Guide was walked, so no later launch draws it.
export type Guiding = {
    readonly app: string;
    readonly finish: () => void;
    readonly follow: (heard: (walked: Walked) => void) => () => void;
    readonly login: (on: boolean) => Promise<Ran>;
    readonly name: (typed: string) => Promise<Ran>;
    readonly notify: () => Promise<Ran>;
    readonly own: () => Promise<Ran>;
    readonly pane: () => Promise<Ran>;
    readonly reach: () => Promise<Ran>;
};
