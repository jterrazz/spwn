import type { Acts, Reads } from '@spwn/core/kernel/call/call';
import type { Mode } from '@spwn/core/kernel/failure/mode';

import { made, shown, tree, validated } from './documents.ts';
import type { Made, Shown, Tree, Validated } from './documents.ts';
import { copyInput, editInput, listInput, newInput, showInput, validateInput } from './inputs.ts';
import {
    badKind,
    badName,
    cloneForeign,
    cloneMoved,
    exists,
    invalid,
    noFile,
    noSource,
    notYours,
    unkept,
    unreadable,
} from './modes.ts';

// value: how a read of a source ends when what it holds cannot be told, whoever asked for it; a name no source holds is
// no such failure.
export const unread: readonly Mode[] = [cloneMoved, cloneForeign, unreadable, unkept];

export const list: Reads<typeof listInput, Tree> = {
    answers: tree,
    errors: [badKind, noSource, cloneMoved, cloneForeign, unreadable],
    example: 'library list --source spwn --kind pack',
    inputs: listInput,
    mark: 'reads',
    name: 'library.list',
    summary: 'List the Library as a tree: each source, each kind, each file, with what it is.',
};

export const show: Reads<typeof showInput, Shown> = {
    answers: shown,
    errors: [badName, noFile, noSource, cloneMoved, cloneForeign, unreadable],
    example: 'library show @spwn/agent-ready',
    inputs: showInput,
    mark: 'reads',
    name: 'library.show',
    summary: 'Show one file: what it names, which files name it, where it lives, and its text.',
};

// value: Go's `New`, named `create` here since `new` is a word of the language. It writes a file of the owner, so it
// acts, though it asks no word.
export const create: Acts<typeof newInput, Made> = {
    answers: made,
    errors: [badKind, badName, exists, unreadable],
    example: 'library new pack web-tools',
    inputs: newInput,
    mark: 'acts',
    name: 'library.new',
    summary:
        "Create a file of yours from the kind's starting text, and print its path; it never replaces a file.",
};

export const copy: Acts<typeof copyInput, Made> = {
    answers: made,
    errors: [badName, noFile, noSource, cloneMoved, cloneForeign, exists, unreadable],
    example: 'library copy @spwn/agent-ready my-agent-ready',
    inputs: copyInput,
    mark: 'acts',
    name: 'library.copy',
    summary: 'Copy a file that ships or that a shared source gives to yours, so you can change it.',
};

export const edit: Reads<typeof editInput, Made> = {
    answers: made,
    errors: [badName, notYours, noFile],
    example: 'library edit web-tools',
    inputs: editInput,
    mark: 'reads',
    name: 'library.edit',
    summary:
        'Answer the path of a file of yours, which your editor opens; one that is not yours is refused.',
};

export const validate: Reads<typeof validateInput, Validated> = {
    answers: validated,
    errors: [badName, noFile, noSource, cloneMoved, cloneForeign, invalid, unreadable],
    example: 'library validate ./my-source',
    inputs: validateInput,
    mark: 'reads',
    name: 'library.validate',
    summary:
        "Check files or a source's folder: the layout, every key the Library reads, every name they give.",
};
