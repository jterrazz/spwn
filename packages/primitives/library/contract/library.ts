import type { Acts, Fresh, Plans, Reads } from '@spwn/core/kernel/call/call';
import type { Mode } from '@spwn/core/kernel/failure/mode';

import {
    byHand,
    inherited,
    meanwhile,
    throughPack,
    unreachablePiece,
    valueRefused,
} from './changing.ts';
import { changed, made, shown, tree, validated } from './documents.ts';
import type { Changed, Made, Shown, Tree, Validated } from './documents.ts';
import {
    changeInput,
    copyInput,
    editInput,
    listInput,
    newInput,
    showInput,
    validateInput,
} from './inputs.ts';
import {
    badKind,
    badName,
    exists,
    folderForeign,
    folderRefused,
    invalid,
    noFile,
    noSource,
    notYours,
    unkept,
    unreadable,
} from './modes.ts';

// value: how a read of a source ends when what it holds cannot be told, whoever asked for it; a name no source holds is
// no such failure.
export const unread: readonly Mode[] = [folderForeign, folderRefused, unreadable, unkept];

// value: how long the Library is worth showing: until an act that writes a file of it, or follows, updates or drops a
// source. You edit those files by hand, which is no act of Spwn, so thirty seconds at most.
const fresh: Fresh = {
    after: [
        'library.*',
        'sources.*',
        'machinefile.*',
        'plugins.import',
        'memory.reset',
        'needs.fix',
        'setup.init',
    ],
    most: 30,
};

export const list: Reads<typeof listInput, Tree> = {
    answers: tree,
    errors: [badKind, noSource, ...unread],
    example: 'library list --source spwn --kind pack',
    fresh,
    inputs: listInput,
    mark: 'reads',
    name: 'library.list',
    scope: 'never',
    summary: 'List the Library as a tree: each source, each kind, each file, with what it is.',
};

export const show: Reads<typeof showInput, Shown> = {
    answers: shown,
    errors: [badName, noFile, noSource, ...unread],
    example: 'library show @spwn/agent-ready',
    fresh,
    inputs: showInput,
    mark: 'reads',
    name: 'library.show',
    scope: 'never',
    summary: 'Show one file: what it names, which files name it, where it lives, and its text.',
};

// value: `create` makes a new source. It writes a file of the owner, whose plan says it whole, though it asks no word.
export const create: Plans<typeof newInput, Made> = {
    answers: made,
    errors: [badKind, badName, noSource, exists, invalid, meanwhile, valueRefused, ...unread],
    example: 'library new pack web-tools',
    inputs: newInput,
    mark: 'plans',
    name: 'library.new',
    scope: 'never',
    summary:
        "Create a file of yours, or in a folder you opened, from the kind's starting text or the one you give, and print its path; it never replaces a file.",
};

export const copy: Acts<typeof copyInput, Made> = {
    answers: made,
    errors: [badName, noFile, noSource, exists, ...unread],
    example: 'library copy @spwn/agent-ready my-agent-ready',
    inputs: copyInput,
    mark: 'acts',
    name: 'library.copy',
    scope: 'never',
    summary: 'Copy a file of any source to yours, or to a folder you opened, so you can change it.',
};

export const edit: Reads<typeof editInput, Made> = {
    answers: made,
    errors: [badName, notYours, noFile, noSource, ...unread],
    example: 'library edit web-tools',
    inputs: editInput,
    mark: 'reads',
    name: 'library.edit',
    scope: 'never',
    summary:
        'Answer the path of a file of yours or of a folder you opened, which your editor opens; any other is refused.',
};

// invariant: a change is asked on this Mac alone, by its owner: a paired Mac, a rule and a guest have no such call.
export const change: Plans<typeof changeInput, Changed> = {
    answers: changed,
    errors: [
        badName,
        notYours,
        noFile,
        noSource,
        inherited,
        throughPack,
        unreachablePiece,
        byHand,
        meanwhile,
        valueRefused,
        invalid,
        ...unread,
    ],
    example: 'library change web-dev --add @spwn/git --plan',
    inputs: changeInput,
    mark: 'plans',
    name: 'library.change',
    scope: 'never',
    summary:
        'Change a Machinefile or a pack of yours: add or drop a plugin or a pack, set its size, image or parent; every other line stays, and no machine is touched.',
};

export const validate: Reads<typeof validateInput, Validated> = {
    answers: validated,
    errors: [badName, noFile, noSource, invalid, ...unread],
    example: 'library validate ./my-source',
    here: (input) => input.name !== '',
    inputs: validateInput,
    mark: 'reads',
    name: 'library.validate',
    scope: 'never',
    summary:
        "Check files or a source's folder: the layout, every key the Library reads, every name they give.",
};
