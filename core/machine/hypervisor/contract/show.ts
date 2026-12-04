import type { Reads } from '../../../kernel/call/call.ts';
import { wire } from '../../../kernel/schema/schema.ts';

// value: the hypervisor in use, as the engine reads its own copy: its name; how the engine holds that copy, `trusted`
// when it would run it, `untrusted` when it would refuse it, `not-placed` when nothing stands at its place yet and
// `not-read` when its folder of data could not be read, never another word; and the version its copy says, only for a
// copy the engine would run and only when it says one. The version is the one the copy's Info.plist names: the sum
// recorded at install covers the program alone, so a trusted copy's version is said, never proved.
export type Shown = { readonly name: string; readonly trust: string; readonly version?: string };

// value: every word `trust` may hold.
export const trusts = ['trusted', 'untrusted', 'not-placed', 'not-read'] as const;

const shown = wire.document('Shown', {
    name: wire.text(),
    trust: wire.text(),
    version: wire.sometimes(wire.text()),
});

const noInput = {} as const;

// invariant: showing changes nothing and takes nothing: no input, no word and no path from its caller; it reads the
// engine's own copy at its own place and answers fixed words and a version alone, never a path nor what a refusal
// said, and it is answered to This Mac alone.
export const show: Reads<typeof noInput, Shown> = {
    answers: shown,
    errors: [],
    example: 'hypervisor show',
    inputs: noInput,
    mark: 'reads',
    name: 'hypervisor.show',
    summary:
        'Show the hypervisor that runs the machines of this Mac: its version, and whether Spwn trusts its copy.',
};
