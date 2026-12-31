import type { Confirms, Plans, Reads } from '../../../kernel/call/call.ts';
import { applied, diff, explained, following, listing, plan, validation } from './documents.ts';
import type {
    Applied,
    Diff,
    Explained,
    Following,
    Listing,
    Plan,
    Validation,
} from './documents.ts';
import {
    applyInput,
    diffInput,
    explainInput,
    fileInput,
    followInput,
    listInput,
    unfollowInput,
    updateInput,
    validateInput,
} from './inputs.ts';
import {
    applying,
    badExtends,
    badFile,
    badPhase,
    followsAnother,
    followsNone,
    invalid,
    keyRefused,
    needsRow,
    noFile,
    noKey,
    noRow,
    planChanged,
    previewTooLarge,
    rootKept,
    rootRefused,
    rootUnsupervised,
    stepFailed,
    unknownKey,
    unreadable,
    unseen,
    updateChanged,
    waitsOnItself,
} from './modes.ts';

// value: the project is one escaped component so a folder with spaces survives the list of recipes.
// The path stays verbatim for the reader's confinement check, including every dot and empty step.
export const projectPrefix = 'project:';

// value: the recipe as named by the caller, without the project carried to the reader.
export function imagePath(file: string): string {
    return file.startsWith(projectPrefix) ? file.slice(file.indexOf('/') + 1) : file;
}

export function imageFiles(folder: string, word: string): string {
    return word
        .split(/(?<space>\s+)/u)
        .map((file) =>
            file.trim() === '' || libraryName(file)
                ? file
                : `${projectPrefix}${encodeURIComponent(folder)}/${file}`,
        )
        .join('');
}

const bare = /^[a-z0-9][a-z0-9-]{0,62}$/u;

// invariant: a word names a file of the Library when it says its source, `@<source>/<name>`, or is a bare name, small
// letters, digits and dashes with no dot and no slash, the owner's own; any other word is a path of the project, so
// `./dev` names the project's file where `dev` names his Library's. A path of the project is a path of the Mac that
// answers, refused to a paired Mac.

export function libraryName(word: string): boolean {
    return word.startsWith('@') || bare.test(word);
}

// value: whether a call that reads a file by the word given names a path of the Mac that answers: any word given is
// held to, a Library name included, until a paired Mac may read his Library; none given is the file the machine
// follows. A follow
// names a file of the project whatever word it is given, none included, so it is a path of the Mac that answers always.

function projectPath(file: string): boolean {
    return file !== '';
}

function named(file: string): string {
    return file === '' ? 'the file the machine follows' : file;
}

export const planOf: Reads<typeof fileInput, Plan> = {
    answers: plan,
    errors: [
        noRow,
        noFile,
        badFile,
        unreadable,
        unknownKey,
        keyRefused,
        followsNone,
        badPhase,
        waitsOnItself,
        badExtends,
    ],
    example: 'machinefile plan --on dev',
    far: true,
    here: (input) => projectPath(input.machinefile),
    inputs: fileInput,
    mark: 'reads',
    name: 'machinefile.plan',
    summary: 'Say what would bring a machine to what its file declares, and change nothing.',
};

export const apply: Plans<typeof applyInput, Applied> = {
    answers: applied,
    confirm: (input) => {
        let removes =
            input.remove === 'true'
                ? ', what Spwn installed for it that it no longer lists taken back'
                : '';
        if (input.only !== null) {
            const count = input.only.split(',').length;
            const seen = input.seen ?? '';
            const total = /^[1-9][0-9]*-[a-f0-9]{16}$/u.test(seen) ? seen.split('-')[0] : undefined;
            removes +=
                total === undefined
                    ? `, ${String(count)} selected ${count === 1 ? 'row' : 'rows'}`
                    : `, ${String(count)} of ${total} rows`;
        }
        if (input.seen === null) {
            removes += removes === '' ? '' : ',';
            return {
                consequence: `nothing yet: the plan of ${named(input.machinefile)}${removes} is shown first, with its digest, and only that plan runs, given back with --seen`,
                shows: true,
            };
        }
        return {
            consequence: `the machine is changed by the plan ${input.seen} of ${named(input.machinefile)}${removes}, and by nothing else`,
        };
    },
    erases: 'remove',
    errors: [
        noRow,
        needsRow,
        noFile,
        badFile,
        unreadable,
        unknownKey,
        keyRefused,
        stepFailed,
        followsAnother,
        followsNone,
        previewTooLarge,
        unseen,
        planChanged,
        rootRefused,
        rootKept,
        rootUnsupervised,
        applying,
        badPhase,
        waitsOnItself,
        badExtends,
    ],
    example: 'machinefile apply --on dev --seen 6f5fd6b874e3a3ad --yes',
    far: true,
    here: (input) => projectPath(input.machinefile),
    inputs: applyInput,
    mark: 'plans',
    name: 'machinefile.apply',
    summary:
        'Run the plan of a file on a machine, step by step: a step that fails stops the steps of its key, and the other keys go on.',
};

export const update: Plans<typeof updateInput, Applied> = {
    answers: applied,
    confirm: (input) =>
        input.seen === null
            ? {
                  consequence: `nothing yet: the update of ${named(input.machinefile)} is shown first, with its digest, and only those steps run, given back with --seen`,
                  shows: true,
              }
            : {
                  consequence: `the machine is changed by the update ${input.seen} of ${named(input.machinefile)}, and by nothing else; the file is not written`,
              },
    errors: [
        noFile,
        badFile,
        unreadable,
        unknownKey,
        keyRefused,
        stepFailed,
        followsAnother,
        followsNone,
        unseen,
        updateChanged,
        rootRefused,
        rootKept,
        rootUnsupervised,
        applying,
        waitsOnItself,
        badExtends,
    ],
    example: 'machinefile update --on dev --seen 6f5fd6b874e3a3ad --yes',
    far: true,
    here: (input) => projectPath(input.machinefile),
    inputs: updateInput,
    mark: 'plans',
    name: 'machinefile.update',
    summary:
        'Move every item a file lists as far as the file allows, and say what moved; the file itself is never written.',
};

export const diffOf: Reads<typeof diffInput, Diff> = {
    answers: diff,
    errors: [
        noFile,
        badFile,
        unreadable,
        unknownKey,
        keyRefused,
        followsNone,
        waitsOnItself,
        badExtends,
    ],
    example: 'machinefile diff --on dev --files',
    far: true,
    here: (input) => projectPath(input.machinefile),
    inputs: diffInput,
    mark: 'reads',
    name: 'machinefile.diff',
    summary: 'Say where a machine differs from its file, one row per key, and never act.',
};

export const follow: Plans<typeof followInput, Following> = {
    answers: following,
    errors: [noFile, badFile, unreadable, unknownKey, badExtends],
    example: 'machinefile follow --on dev machines/dev.yaml',
    far: true,
    here: () => true,
    inputs: followInput,
    mark: 'plans',
    name: 'machinefile.follow',
    summary: 'Make a machine follow a file from now on, and apply nothing.',
};

export const unfollow: Confirms<typeof unfollowInput, Following> = {
    answers: following,
    confirm: () => ({
        consequence:
            'the machine is no longer brought to what its file says; its scopes and its protection are withdrawn, nothing installed is removed, and a plan already running its steps finishes them',
    }),
    errors: [applying, keyRefused],
    example: 'machinefile unfollow --on dev --yes',
    far: true,
    inputs: unfollowInput,
    mark: 'confirm',
    name: 'machinefile.unfollow',
    summary:
        'Make a machine follow no file, withdraw its scopes and protection, and remove nothing it holds.',
};

export const list: Reads<typeof listInput, Listing> = {
    answers: listing,
    errors: [],
    example: 'machinefile list --on dev',
    far: true,
    // value: it plans every key of the file, so any act may change its answer; an edit by hand is no act.
    fresh: { after: ['*'], most: 360 },
    inputs: listInput,
    mark: 'reads',
    name: 'machinefile.list',
    summary:
        'List the Machinefile a machine follows, by its source, and whether the machine matches it; change nothing.',
};

export const explain: Reads<typeof explainInput, Explained> = {
    answers: explained,
    errors: [noFile, badFile, unreadable, followsNone, badExtends, noKey],
    example: 'machinefile explain greeting --on dev',
    here: (input) => projectPath(input.file),
    inputs: explainInput,
    mark: 'reads',
    name: 'machinefile.explain',
    summary:
        'Say each value a Machinefile ends up with, and the file it comes from, and change nothing.',
};

export const validate: Reads<typeof validateInput, Validation> = {
    answers: validation,
    errors: [invalid],
    example: 'machinefile validate machines/laptop.yaml',
    here: () => true,
    inputs: validateInput,
    mark: 'reads',
    name: 'machinefile.validate',
    summary: 'Check each file and its plan for the machine, without running any steps.',
};
