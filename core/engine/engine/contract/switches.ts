import type { InputOf, Plans } from '../../../kernel/call/call.ts';
import { undoneIn } from '../../../kernel/call/undone.ts';
import { failed, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { bool, Document, label, object, required, wire } from '../../../kernel/schema/schema.ts';
import type { Carried } from '../../../kernel/schema/schema.ts';
import { noMachine, unreachable } from '../../host/host.ts';
import { noExtension } from './extensions.ts';

// value: the extension a switch turns, by the name it gives itself, and what it is turned for: one machine, or several.
const turnedInput = {
    extension: {
        help: 'the name of an extension of this build, as extensions list says it',
        how: 'argument',
    },
    machine: { help: 'the machine to turn it for', how: 'flag', short: 'm' },
    all: { help: 'choose for every machine of this engine', how: 'switch' },
} as const;

export type Turned = InputOf<typeof turnedInput>;

// value: one machine as a choice for several leaves it: whether it changes, how the extension stands there, `on`,
// `off`, `absent` or `unread`, what decides it, why a machine that does not change keeps what it has, and why it
// may still hold what the extension kept alive there.
const reached = wire.document('Reached', {
    machine: wire.text(),
    changes: wire.bool(),
    state: wire.text(),
    from: wire.sometimes(wire.text()),
    says: wire.sometimes(wire.text()),
    held: wire.sometimes(wire.text()),
});

export type Reached = Carried<typeof reached>;

// value: a choice for several machines: each machine of this engine, the linked Macs it leaves out, whose engines keep
// their own choices, and why those could not be read.
const widely = wire.document('Widely', {
    machines: wire.list(reached),
    beyond: wire.list(wire.text()),
    says: wire.sometimes(wire.text()),
});

export type Widely = Carried<typeof widely>;

// invariant: a machine is not done when it may still hold what the extension kept there, or could not be read, so was
// not asked to let go. One whose own choice or file decides, and a linked Mac, were never the choice's to change.
function leftIn({ widely: wide }: { readonly widely?: Widely }): readonly string[] {
    return (wide?.machines ?? [])
        .filter((one) => one.held !== undefined || one.state === 'unread')
        .map((one) => one.machine);
}

const askAgain =
    'the same command again, which asks what is left, once what the answer says of each is solved';

// value: an extension as it was turned: on one machine, or for several, each named under `widely`.
const switched = wire.document('Switched', {
    extension: wire.text(),
    machine: wire.sometimes(wire.text()),
    on: wire.bool(),
    widely: wire.sometimes(widely),
});

export type Switched = Carried<typeof switched>;

// value: an extension on one machine once the choice made for that machine is removed: on or off, and what decides it
// now: `file`, `all` or `default`; or each machine under `widely`, when the choice was made for several.
const unsetAnswer = wire.document('Unset', {
    extension: wire.text(),
    machine: wire.sometimes(wire.text()),
    on: wire.sometimes(wire.bool()),
    from: wire.sometimes(wire.text()),
    widely: wire.sometimes(widely),
});

export type Unset = Carried<typeof unsetAnswer>;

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

export const badScope = new Mode({
    code: 'engine.bad-scope',
    repair: 'use --all alone, or --machine for one machine',
    type: refused,
    when: 'the choice names one machine and every machine, so which it is for cannot be told',
});

export const badSwitches = new Mode({
    code: 'engine.bad-switches',
    repair: 'write under `extensions:` one line per extension, its name then `on` or `off`, as `extensions list` names them',
    type: refused,
    when: 'what the key `extensions` holds is not each extension of this build by its name, `on` or `off`',
});

// invariant: a name this build does not have is refused where its writer is, at a plan or an apply: a misspelt name
// would leave running what the person wanted off.
export const strangeName = new Mode({
    code: 'engine.unknown-extension',
    repair: 'correct the name under `extensions:`, as `extensions list` writes it, or update Spwn if the file is written for a newer one',
    type: refused,
    when: 'a line under `extensions:` names no extension of this build, so it would turn nothing on or off',
});

// invariant: a page or a call of an extension switched off on the machine it names is refused before it runs (plan
// amendment 159, `design/EXTENSION-ADAPTERS.md` section 5); one marked `opt` is not, since its calls turn it on.
export const switchedOff = new Mode({
    code: 'engine.off',
    repair: 'turn it on for the machine: `extensions on <extension> --machine <machine>`',
    type: refused,
    when: 'the extension is switched off on this machine: it is absent and idle there until it is turned on',
});

// invariant: a switch that cannot be read is neither on nor off: what would act, record or check waits until it can be,
// so a part its owner turned off is never started by a failed read.
export const switchUnread = new Mode({
    code: 'engine.switch-unread',
    repair: 'read the cause above. If it is a line of the file the machine follows, correct it, or stop following the file with `machinefile unfollow`. If it is what Spwn remembers, `extensions on` or `extensions off` writes it again',
    type: failed,
    when: 'whether the extension is on for this machine could not be read, so nothing of it ran there',
});

// invariant: the switch is off whatever its extension could not let go: the same command tries the rest again.
export const notLetGo = new Mode({
    code: 'engine.not-let-go',
    repair: 'read the cause above, then run the same `extensions off` again: it stays off, and lets go of what is left',
    type: failed,
    when: 'the extension is off for this machine, but something it kept there may still be held',
});

const errors = [noExtension, unnamed, badScope, declared, badSwitches, noMachine, unreachable];

// invariant: a switch changes what the engine keeps of a machine and asks no word; its plan says what would change
// there, refuses what the switch would refuse, and writes nothing.
export const on: Plans<typeof turnedInput, Switched> = {
    answers: switched,
    errors,
    example: 'extensions on example --machine linux-dev',
    inputs: turnedInput,
    mark: 'plans',
    name: 'extensions.on',
    summary:
        "Turn an extension on for one machine, or for several: its pages come back in each one's navigation.",
    undone: undoneIn(switched, askAgain, leftIn),
};

export const off: Plans<typeof turnedInput, Switched> = {
    answers: switched,
    errors: [...errors, notLetGo],
    example: 'extensions off example --machine linux-dev',
    inputs: turnedInput,
    mark: 'plans',
    name: 'extensions.off',
    summary:
        "Turn an extension off for one machine, or for several: it leaves each one's navigation, and nothing it holds is deleted.",
    undone: undoneIn(switched, askAgain, leftIn),
};

export const unset: Plans<typeof turnedInput, Unset> = {
    answers: unsetAnswer,
    errors: [noExtension, unnamed, badScope, badSwitches, noMachine, unreachable, notLetGo],
    example: 'extensions unset example --machine linux-dev',
    inputs: turnedInput,
    mark: 'plans',
    name: 'extensions.unset',
    summary:
        'Remove the choice made for one machine, or for several: the extension goes back to what is chosen more widely, or to its default.',
    undone: undoneIn(unsetAnswer, askAgain, leftIn),
};
