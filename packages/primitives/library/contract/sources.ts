import type { Acts, Confirms, Plans, Reads } from '@spwn/core/kernel/call/call';

import { followed, removed, sources, updated } from './documents.ts';
import type { Followed, Removed, Sources, Updated } from './documents.ts';
import { addInput, removeInput, sourcesInput, updateInput } from './inputs.ts';
import {
    badAddress,
    badName,
    cloneForeign,
    invalid,
    notFollowed,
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
    summary:
        'List the shared sources this Mac follows: name, address, folder, and the commit its copy stands at; a clone also its path and whether it moved, or the failure it cannot be read with.',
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
        cloneForeign,
        unreadable,
        invalid,
        unkept,
    ],
    example: 'sources add studio git@github.com:harbour--example/harbour-fleet.git',
    here: (input) => input.clone !== '',
    inputs: addInput,
    mark: 'acts',
    name: 'sources.add',
    summary:
        'Follow a shared repository under a name; its files are then @<name>/... The address is checked first.',
};

export const remove: Confirms<typeof removeInput, Removed> = {
    answers: removed,
    confirm: (input) => ({ consequence: `the files the source ${input.name} alone gives` }),
    errors: [notFollowed, unkept],
    example: 'sources remove studio --yes',
    inputs: removeInput,
    mark: 'confirm',
    name: 'sources.remove',
    summary:
        'Stop following a shared source; nothing is deleted, and every file of yours that names it is said.',
};

export const update: Plans<typeof updateInput, Updated> = {
    answers: updated,
    errors: [
        notFollowed,
        taken,
        badAddress,
        signedAddress,
        unreachable,
        cloneForeign,
        unreadable,
        unkept,
    ],
    example: 'sources update studio',
    inputs: updateInput,
    mark: 'plans',
    name: 'sources.update',
    summary:
        'Take what changed in a shared source since your copy, and say it file by file; no machine is touched.',
};
