import type { InputOf, Plans } from '../../../kernel/call/call.ts';
import { refused } from '../../../kernel/failure/failure.ts';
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
    address: 'packages/core/machine/setup/README.md',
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

export const nameTaken = new Mode({
    code: 'setup.name-taken',
    repair: 'give this Mac a name no machine of yours holds, like "MacBook" or "Mac Mini", with --name',
    type: refused,
    when: 'a machine of yours already holds that name or id',
});

export const noHome = new Mode({
    code: 'setup.no-home',
    repair: 'run it from an account whose HOME is an absolute path',
    type: refused,
    when: 'the home of this account is not an absolute path written clean, so the program has no folder of data',
});

export const initOf: Plans<typeof initInput, Setup> = {
    answers: setup,
    errors: [unnamed, badName, thisMacName, nameTaken, noHome],
    example: 'init --name macbook',
    inputs: initInput,
    mark: 'plans',
    name: 'setup.init',
    scope: 'never',
    summary:
        "Make this computer known to Spwn, safe to run again: it names it and prepares Spwn's folders.",
};

// value: the refusal a face with a person answers by asking the name of this Mac.
export const naming = { call: initOf.name, input: 'name', refused: unnamed };
