import type { Acts, Confirms, Plans, Reads } from '@spwn/core/kernel/call/call';

import { followed, openedFolder, removed, sources, updated } from './documents.ts';
import type { Followed, OpenedFolder, Removed, Sources, Updated } from './documents.ts';
import { addInput, openInput, removeInput, sourcesInput, updateInput } from './inputs.ts';
import {
    badAddress,
    badName,
    folderForeign,
    folderRefused,
    invalid,
    notFollowed,
    readLive,
    reserved,
    signedAddress,
    taken,
    unkept,
    unreachable,
    unreadable,
} from './modes.ts';

export const sourcesOf: Reads<typeof sourcesInput, Sources> = {
    answers: sources,
    errors: [unkept],
    example: 'sources list',
    inputs: sourcesInput,
    mark: 'reads',
    name: 'sources.list',
    scope: 'never',
    summary:
        'List the sources of this Mac: each folder by its path, each repository by its address and the commit its copy stands at, and why one cannot be read.',
};

export const add: Acts<typeof addInput, Followed> = {
    answers: followed,
    errors: [
        badName,
        reserved,
        badAddress,
        signedAddress,
        taken,
        unreachable,
        unreadable,
        invalid,
        unkept,
    ],
    example: 'sources add studio git@github.com:harbour--example/harbour-fleet.git',
    former: {
        clone: '--clone is gone: open the folder where it is with `spwn sources open <path> --name <name>`',
    },
    inputs: addInput,
    mark: 'acts',
    name: 'sources.add',
    scope: 'never',
    summary:
        'Follow a shared repository under a name; its files are then @<name>/... The address is checked first.',
};

// invariant: a folder is opened from this Mac alone, by its path here, and nothing is written in it.
export const open: Acts<typeof openInput, OpenedFolder> = {
    answers: openedFolder,
    errors: [badName, reserved, folderForeign, folderRefused, taken, unreadable, unkept],
    example: 'sources open ~/fleet',
    here: () => true,
    inputs: openInput,
    mark: 'acts',
    name: 'sources.open',
    scope: 'never',
    summary:
        'Open a folder of this Mac as a source, read as it is; its files are then @<name>/... and nothing is written in it.',
};

export const remove: Confirms<typeof removeInput, Removed> = {
    answers: removed,
    confirm: (input) => ({ consequence: `the files the source ${input.name} alone gives` }),
    errors: [notFollowed, unkept],
    example: 'sources remove studio --yes',
    inputs: removeInput,
    mark: 'confirm',
    name: 'sources.remove',
    scope: 'never',
    summary:
        'Close a folder or stop following a repository; nothing is deleted, and every file and machine that names it is said.',
};

export const update: Plans<typeof updateInput, Updated> = {
    answers: updated,
    errors: [notFollowed, readLive, unreachable, unreadable, unkept],
    example: 'sources update studio',
    inputs: updateInput,
    mark: 'plans',
    name: 'sources.update',
    scope: 'never',
    summary:
        'Take what changed at the address of a source since your copy, and say it file by file; no machine is touched.',
};
