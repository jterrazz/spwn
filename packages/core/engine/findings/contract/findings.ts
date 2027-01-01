import type { InputOf, Plans, Reads } from '../../../kernel/call/call.ts';
import { failed, notFound, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import {
    Document,
    label,
    nonEmpty,
    object,
    pattern,
    required,
    string,
    wire,
} from '../../../kernel/schema/schema.ts';

// value: what `needs list` is asked: every need, the cleared ones too, when `--all` is given.
const listInput = {
    all: { help: 'list the needs cleared at this Mac too', how: 'switch' },
} as const;

// value: the need asked for, by the id `needs list` gives it.
const needInput = {
    id: { help: 'the need, by the id needs list gives it', how: 'argument' },
} as const;

export type ListInput = InputOf<typeof listInput>;
export type NeedInput = InputOf<typeof needInput>;

// value: the call that fixes a need on this Mac: its name, as the command line names it, and its inputs by name.
export type Fix = { readonly arguments: Readonly<Record<string, string>>; readonly call: string };

const fix = wire.document('Fix', { call: wire.text(), arguments: wire.map(wire.text()) });

// value: one thing that needs the owner: its id, the Mac that read it, the machine it is about, the check that found
// it, its tone, `bad` for what stops a part of the work now, `warn` for the rest, and never another word; what it says
// and the repair in words, and the call that fixes it, which only a need this Mac read can carry; whether the check
// could not be read at all; and whether the owner cleared it at this Mac, listed only when every need is asked for.
export type Need = {
    readonly check: string;
    readonly cleared: boolean;
    readonly fix?: Fix;
    readonly from: string;
    readonly id: string;
    readonly machine: string;
    readonly repair: string;
    readonly says: string;
    readonly tone: string;
    readonly unread: boolean;
};

const need = wire.document('Need', {
    id: wire.text(),
    from: wire.text(),
    machine: wire.text(),
    check: wire.text(),
    tone: wire.text(),
    says: wire.text(),
    repair: wire.text(),
    fix: wire.sometimes(fix),
    unread: wire.bool(),
    cleared: wire.bool(),
});

// value: a need cleared: its id, which leaves the list until it says something else.
export type Cleared = { readonly need: string };

const cleared = wire.document('Cleared', { need: wire.text() });

// value: how many needs one machine has, in the order the machines are listed.
export type Count = { readonly machine: string; readonly needs: number };

// value: every need and how many each machine has, and when the oldest answer it stands on was read: a check that could
// not be says itself since when. A need another Mac reported is as old as that Mac's own list.
export type Needs = {
    readonly at?: string;
    readonly counts: readonly Count[];
    readonly needs: readonly Need[];
};

const count = wire.document('Count', { machine: wire.text(), needs: wire.integer() });

const needs = wire.document('Needs', {
    needs: wire.list(need),
    counts: wire.list(count),
    at: wire.sometimes(wire.text()),
});

// value: a need fixed: the call that ran, and what it answered in words.
export type Fixed = { readonly call: string; readonly need: string; readonly says: string };

const fixed = wire.document('Fixed', { need: wire.text(), call: wire.text(), says: wire.text() });

const labelled = string(nonEmpty());

const sentence = string();

const framesCounted = string(pattern('^[1-9][0-9]{0,17}$', 'a whole number, one or more'));

// value: a clear as the memory keeps it, under the id of the need: what the need said when the owner cleared it, and
// the Mac that read it, the machine it is about and the check that found it, which its id is drawn from with what it
// says.
export const clearanceDocument = new Document({
    address: 'packages/core/engine/findings/README.md',
    kind: 'clearance',
    root: object('a clear', 'One need the owner cleared at this Mac, kept under its id.', {
        says: required(sentence, 'what the need said when it was cleared', label),
        from: required(labelled, 'the Mac that read the need', label),
        machine: required(
            labelled,
            'the machine the need is about, which a rename of it carries the clear to',
            label,
        ),
        check: required(labelled, 'the check that found the need', label),
    }),
});

// value: what a device tried at this Mac as the memory keeps it, one record per key by its fingerprint: how many
// frames it sent that named a call answered here alone.
export const triedDocument = new Document({
    address: 'packages/core/engine/findings/README.md',
    kind: 'tried',
    root: object(
        'what a device tried',
        'How many frames one device sent this Mac that named a call answered here alone.',
        {
            frames: required(
                framesCounted,
                'the frames it sent that named a call answered here alone',
                label,
            ),
        },
    ),
});

export const unread = new Mode({
    code: 'findings.fleet-unread',
    repair: 'run `spwn machines list` to read why, then list what needs you again',
    type: failed,
    when: 'the machines could not be listed, so what they need could not be read',
});

export const noNeed = new Mode({
    code: 'findings.no-need',
    repair: 'run `spwn needs list` to read the ids of what needs you',
    type: notFound,
    when: 'nothing needs the owner under that id now',
});

export const ambiguous = new Mode({
    code: 'findings.ambiguous',
    repair: 'run `spwn needs list` and clear or fix what you mean on the Mac and the machine it names',
    type: refused,
    when: 'two needs hold that id, so it names neither of them',
});

export const far = new Mode({
    code: 'findings.far',
    repair: 'fix it on the Mac the need names as `from`',
    type: refused,
    when: 'the need was read on another Mac, and nothing of it runs on this one',
});

export const byHand = new Mode({
    code: 'findings.by-hand',
    repair: 'follow the suggested check and run `spwn needs list` again. If the warning persists, inspect the reported problem directly on the machine',
    type: refused,
    when: 'the need has no call that fixes it: its repair is said in words',
});

export const list: Reads<typeof listInput, Needs> = {
    answers: needs,
    errors: [unread],
    example: 'needs list',
    far: true,
    // value: every act may settle a need, and so may a machine or a permission read otherwise. The notices read the needs every five minutes while they are watched, so a
    // little more than that adds no reading to theirs.
    fresh: { after: ['*', 'machines.list', 'permissions.list'], most: 360 },
    inputs: listInput,
    mark: 'reads',
    name: 'needs.list',
    scope: 'never',
    summary:
        'List what needs the owner on every machine that is there, ranked, and counted per machine; a need cleared at this Mac is listed with --all alone.',
};

export const show: Reads<typeof needInput, Need> = {
    answers: need,
    errors: [unread, noNeed, ambiguous],
    example: 'needs show 3f2a9c1e',
    far: true,
    inputs: needInput,
    mark: 'reads',
    name: 'needs.show',
    scope: 'never',
    summary:
        'Show one thing that needs the owner: where it was read, what it says and how it is fixed.',
};

export const fixing: Plans<typeof needInput, Fixed> = {
    answers: fixed,
    errors: [unread, noNeed, ambiguous, far, byHand],
    example: 'needs fix 3f2a9c1e',
    inputs: needInput,
    mark: 'plans',
    name: 'needs.fix',
    scope: 'never',
    summary:
        'Fix one thing that needs the owner on this Mac, by the call it carries; a need read on another Mac is refused.',
};

export const clear: Plans<typeof needInput, Cleared> = {
    answers: cleared,
    errors: [unread, noNeed, ambiguous],
    example: 'needs clear 3f2a9c1e',
    inputs: needInput,
    mark: 'plans',
    name: 'needs.clear',
    scope: 'never',
    summary:
        'Clear one thing that needs the owner from the list, at this Mac alone, until it says something else.',
};
