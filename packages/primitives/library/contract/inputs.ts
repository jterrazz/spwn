import type { InputOf } from '@spwn/core/kernel/call/call';

export const listInput = {
    source: { help: "one source only: yours, spwn or a shared source's name", how: 'flag' },
    kind: {
        help: 'one kind only: image, plugin, pack, template, machinefile',
        how: 'flag',
    },
} as const;

export const showInput = {
    name: {
        help: 'a Library name: bare for yours, @spwn/<name>, @<source>/<name>',
        how: 'argument',
    },
} as const;

export const newInput = {
    kind: { help: 'the kind of the file', how: 'argument' },
    name: { help: 'a bare name: the file is yours', how: 'argument' },
} as const;

export const copyInput = {
    name: { help: 'the file to copy: @spwn/<name> or @<source>/<name>', how: 'argument' },
    'new-name': {
        help: 'the bare name of your copy; the same name when absent',
        how: 'argument-optional',
    },
} as const;

export const editInput = { name: { help: 'a bare name of yours', how: 'argument' } } as const;

export const validateInput = {
    name: {
        help: "a Library name or a source's folder; every file of yours when absent",
        how: 'argument-optional',
        path: true,
    },
} as const;

export const sourcesInput = {} as const;

export const addInput = {
    name: { help: 'the name its files are then given, @<name>/...', how: 'argument' },
    url: {
        help: 'its git address, over https or ssh; with --clone, the address its origin must have',
        how: 'argument-optional',
    },
    folder: {
        help: 'the folder of the repository the Library is under; its root when absent',
        how: 'flag',
    },
    clone: {
        help: 'the path of a clone of yours, read at its commit and never fetched nor written',
        how: 'flag',
        path: true,
    },
} as const;

export const removeInput = {
    name: { help: "the shared source's name", how: 'argument' },
} as const;

export const updateInput = {
    name: { help: 'one shared source; every one when absent', how: 'argument-optional' },
} as const;

export type ListInput = InputOf<typeof listInput>;
export type ShowInput = InputOf<typeof showInput>;
export type NewInput = InputOf<typeof newInput>;
export type CopyInput = InputOf<typeof copyInput>;
export type EditInput = InputOf<typeof editInput>;
export type ValidateInput = InputOf<typeof validateInput>;
export type AddInput = InputOf<typeof addInput>;
export type RemoveInput = InputOf<typeof removeInput>;
export type UpdateInput = InputOf<typeof updateInput>;
