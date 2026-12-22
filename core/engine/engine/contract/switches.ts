import type { Acts, InputOf } from '../../../kernel/call/call.ts';
import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { bool, Document, label, object, required, wire } from '../../../kernel/schema/schema.ts';
import { noMachine, unreachable } from '../../host/host.ts';
import { noExtension } from './extensions.ts';

// value: the extension a switch turns, by the name it gives itself, and the machine it is turned for.
const turnedInput = {
    extension: {
        help: 'the name of an extension of this build, as extensions list says it',
        how: 'argument',
    },
    machine: { help: 'the machine to turn it for', how: 'flag', short: 'm' },
} as const;

export type Turned = InputOf<typeof turnedInput>;

// value: an extension of this build as it now stands on one machine: on, or off.
export type Switched = {
    readonly extension: string;
    readonly machine: string;
    readonly on: boolean;
};

const switched = wire.document('Switched', {
    extension: wire.text(),
    machine: wire.text(),
    on: wire.bool(),
});

// value: one switch as the memory keeps it: whether an extension is on for one machine.
export type Switch = { readonly on: boolean };

const onField = required(bool(), 'whether the extension is on for the machine', label);

export const switchDocument = new Document({
    address: 'core/engine/engine/README.md',
    kind: 'switch',
    root: object('a switch', 'Whether one extension is on for one machine.', { on: onField }),
});

// value: the key of a Machinefile that says which extensions are on for the machine that follows it, each by its
// name, `on` or `off`; an extension the file does not name is on.
export const switchesKey = 'extensions';

export const declared = new Mode({
    code: 'engine.declared',
    repair: 'edit the entry under `extensions` in the followed file. Check the result with `machinefile explain extensions --on <machine>`',
    type: refused,
    when: 'the Machinefile the machine follows names this extension under `extensions:`, and the file wins, which Spwn never rewrites: write this line there instead',
});

export const unnamed = new Mode({
    code: 'engine.no-machine-named',
    repair: 'name the machine with --machine',
    type: refused,
    when: 'no machine was named, and this terminal works on none',
});

export const badSwitches = new Mode({
    code: 'engine.bad-switches',
    repair: 'write under `extensions:` one line per extension, its name then `on` or `off`, as `extensions list` names them',
    type: refused,
    when: 'what the key `extensions` holds is not each extension of this build by its name, `on` or `off`',
});

// invariant: a page or a call of an extension switched off on the machine it names is refused before it runs (plan
// amendment 159, `design/EXTENSION-ADAPTERS.md` section 5); one marked `opt` is not, since its calls turn it on.
export const switchedOff = new Mode({
    code: 'engine.off',
    repair: 'turn it on for the machine: `extensions on <extension> --machine <machine>`',
    type: refused,
    when: 'the extension is switched off on this machine: it is absent and idle there until it is turned on',
});

const errors = [noExtension, unnamed, declared, badSwitches, noMachine, unreachable];

// invariant: a switch changes what the engine keeps of a machine, asks no word and answers no plan: it is an act.
export const on: Acts<typeof turnedInput, Switched> = {
    answers: switched,
    errors,
    example: 'extensions on example --machine linux-dev',
    inputs: turnedInput,
    mark: 'acts',
    name: 'extensions.on',
    summary:
        "Turn an extension on for one machine: its pages come back in that machine's navigation.",
};

export const off: Acts<typeof turnedInput, Switched> = {
    answers: switched,
    errors,
    example: 'extensions off example --machine linux-dev',
    inputs: turnedInput,
    mark: 'acts',
    name: 'extensions.off',
    summary:
        "Turn an extension off for one machine: it leaves that machine's navigation, and nothing it holds is deleted.",
};
