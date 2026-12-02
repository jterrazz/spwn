import type { InputOf } from '../../../kernel/call/call.ts';

const named = {
    help: 'a file of the project; the one the machine follows when left out',
    how: 'argument-optional',
    path: true,
} as const;

// value: the file a call reads, when one is named; the one the machine follows when none is.
export const fileInput = {
    machinefile: named,
    phase: {
        help: "the part of the machine's life planned: image, boot or apply; apply when left out",
        how: 'flag',
    },
} as const;

export const applyInput = {
    machinefile: named,
    phase: {
        help: "the part of the machine's life carried out: image, boot or apply; apply when left out",
        how: 'flag',
    },
    remove: {
        help: "also take back what Spwn installed for the file that it lists no longer; asks the machine's name",
        how: 'switch',
    },
    // value: the digest of the plan a person read, which `machinefile plan` answers and an apply with none shows; null
    // when no plan was read, and then nothing runs.
    seen: {
        held: 'optional',
        help: 'the digest of the plan you read; only that plan runs, and the apply is refused when the plan is no longer that one',
        how: 'flag',
    },
} as const;

export const updateInput = {
    machinefile: named,
    // value: the digest of the update a person read, which an update with none shows; null when none was read, and
    // then nothing runs.
    seen: {
        held: 'optional',
        help: 'the digest of the update you read; only those steps run, and the update is refused when they are no longer those',
        how: 'flag',
    },
} as const;

export const diffInput = {
    machinefile: named,
    files: { help: 'show each file an apply would write', how: 'switch' },
} as const;

export const followInput = {
    machinefile: {
        help: 'a file of the project, remembered by its path and never copied',
        how: 'argument',
        path: true,
    },
    // value: the hour of the nightly update, HH:MM; null leaves the hour the machine had.
    nightly: {
        held: 'optional',
        help: 'update the machine from its file every night at that time, HH:MM, while the engine runs',
        how: 'flag',
    },
    'no-nightly': { help: 'stop the nightly update', how: 'switch' },
} as const;

export const unfollowInput = {} as const;

export const listInput = {} as const;

export const explainInput = {
    key: {
        help: 'one key of the file, or a path below it (plugins.git); every key when left out',
        how: 'argument-optional',
    },
    file: {
        help: 'a file of the project to explain; the one the machine follows when left out',
        how: 'flag',
    },
} as const;

export const validateInput = {
    machinefile: {
        help: 'the files of the project to read, by their paths, separated by spaces',
        how: 'words',
    },
} as const;

export type FileInput = InputOf<typeof fileInput>;
export type ApplyInput = InputOf<typeof applyInput>;
export type UpdateInput = InputOf<typeof updateInput>;
export type DiffInput = InputOf<typeof diffInput>;
export type FollowInput = InputOf<typeof followInput>;
export type UnfollowInput = InputOf<typeof unfollowInput>;
export type ListInput = InputOf<typeof listInput>;
export type ExplainInput = InputOf<typeof explainInput>;
export type ValidateInput = InputOf<typeof validateInput>;
