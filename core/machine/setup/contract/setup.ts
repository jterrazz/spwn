import type { InputOf, Plans } from '../../../kernel/call/call.ts';
import { failed, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import {
    Document,
    label,
    nonEmpty,
    object,
    required,
    string,
    wire,
} from '../../../kernel/schema/schema.ts';

// value: what the first run is given: the name of this Mac, kept when it is left out.
const initInput = {
    name: {
        help: 'the name of this Mac, as other devices will see it; the one it has is kept when it is left out',
        how: 'flag',
    },
} as const;

export type Init = InputOf<typeof initInput>;

// value: what the first run left: the name of this Mac, and every folder of the program's data it holds, each made
// when it was not there.
export type Setup = { readonly name: string; readonly folders: readonly string[] };

const setup = wire.document('Setup', { name: wire.text(), folders: wire.list(wire.text()) });

// value: the name of this Mac as the memory keeps it, one record: Spwn's state, never a file of the owner.
export type Named = { readonly name: string };

const nameType = string(nonEmpty());

const thisMac = object('this Mac', 'The name of this Mac, as `spwn init` gave it.', {
    name: required(nameType, 'the name other devices see it by', label),
});

export const namedDocument = new Document<Named>({
    address: 'core/machine/setup/README.md',
    kind: 'this-mac',
    root: thisMac,
});

export const unnamed = new Mode({
    code: 'setup.unnamed',
    repair: 'give it one with spwn init --name <name>',
    type: refused,
    when: 'this Mac has no name yet, and none was given',
});

export const badName = new Mode({
    code: 'setup.bad-name',
    repair: 'give a name like "MacBook" or "Mac Mini" with --name',
    type: refused,
    when: 'a name of this Mac is 1 to 64 characters, with no control character and no invisible mark',
});

export const thisMacName = new Mode({
    code: 'setup.this-mac',
    repair: 'give this Mac a name of its own, like "MacBook" or "Mac Mini", with --name',
    type: refused,
    when: 'This Mac is the word every Mac is called by on its own, so no Mac takes it as its name',
});

export const noHome = new Mode({
    code: 'setup.no-home',
    repair: 'run it from an account whose HOME is an absolute path',
    type: refused,
    when: 'the home of this account is not an absolute path written clean, so the program has no folder of data',
});

export const unowned = new Mode({
    code: 'setup.unowned',
    repair: 'read why below, set the folder of the marker named above right, then run setup own again',
    type: failed,
    when: 'the marker of the account whose engine runs machines of its own could not be made',
});

// value: what the marker of the account whose engine runs machines of its own is: its path from `~/`, and whether
// this run made it, false for one that was there and is kept as it was.
export type Own = { readonly marker: string; readonly made: boolean };

const own = wire.document('Own', { marker: wire.text(), made: wire.bool() });

const ownInput = {} as const;

// invariant: the marker is made by this call alone, the deliberate act of the one account of a Mac whose engine runs
// machines of its own: it always asks the owner's yes, and a paired Mac never asks it (QA-FIX-8 ruling, plan
// amendment 163).
export const ownOf: Plans<typeof ownInput, Own> = {
    answers: own,
    confirm: () => ({
        consequence:
            'Spwn runs machines of its own, on its own tart, in this account from now on; only one account of a Mac should say yes',
    }),
    errors: [noHome, unowned],
    example: 'setup own --yes',
    inputs: ownInput,
    mark: 'plans',
    name: 'setup.own',
    summary:
        'Make this account the one whose engine runs machines of its own on this Mac, after your yes.',
};

export const initOf: Plans<typeof initInput, Setup> = {
    answers: setup,
    errors: [unnamed, badName, thisMacName, noHome],
    example: 'init --name macbook',
    inputs: initInput,
    mark: 'plans',
    name: 'setup.init',
    summary:
        "Make this computer known to Spwn, safe to run again: it names it and prepares Spwn's folders.",
};
