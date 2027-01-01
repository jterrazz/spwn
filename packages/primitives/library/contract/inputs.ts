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
    name: {
        help: 'a bare name: the file is yours; @<folder>/<name> makes it in a folder you opened',
        how: 'argument',
    },
    text: {
        help: "the whole text it takes, in place of the kind's starting text",
        held: 'optional',
        how: 'flag',
    },
    seen: {
        help: 'the digest of the plan you read: another text, folder or meaning by now is refused',
        how: 'flag',
    },
} as const;

export const copyInput = {
    name: { help: 'the file to copy: @spwn/<name> or @<source>/<name>', how: 'argument' },
    'new-name': {
        help: 'the name of your copy, bare or @<folder>/<name>; the same name in yours when absent',
        how: 'argument-optional',
    },
} as const;

export const editInput = {
    name: { help: 'a name of yours, or @<folder>/<name>', how: 'argument' },
} as const;

export const changeInput = {
    name: {
        help: 'a Machinefile or a pack: a name of yours, or @<folder>/<name>',
        how: 'argument',
    },
    add: {
        help: 'a plugin or a pack to add, by its Library name; give it again for more',
        held: 'list',
        how: 'flag',
    },
    drop: {
        help: 'a plugin or a pack to drop, by its Library name; give it again for more',
        held: 'list',
        how: 'flag',
    },
    image: { help: 'the image it starts from, by its Library name', how: 'flag' },
    extends: { help: 'the Machinefile it extends, by its Library name', how: 'flag' },
    cpus: { help: 'how many processors, like 4', how: 'flag' },
    memory: { help: 'how much memory, like 8G', how: 'flag' },
    disk: { help: 'how large a disk, like 64G', how: 'flag' },
    own: {
        help: 'copy here the list, or the size, it inherits, then change the copy',
        how: 'switch',
    },
    seen: {
        help: 'the sum of the text you read: another text by now is refused',
        how: 'flag',
    },
} as const;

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
    url: { help: 'its git address, over https or ssh', how: 'argument' },
    folder: {
        help: 'the folder of the repository the Library is under; its root when absent',
        how: 'flag',
    },
} as const;

export const openInput = {
    path: { help: 'the folder to read as it is, on this Mac', how: 'argument', path: true },
    name: {
        help: 'the name its files are then given, @<name>/...; the one its files use when absent',
        how: 'flag',
    },
    free: {
        help: 'with no name given, take the next free one, never refused for its name',
        how: 'switch',
    },
} as const;

export const removeInput = {
    name: { help: "the shared source's name", how: 'argument' },
} as const;

export const updateInput = {
    name: {
        help: 'one source followed at an address; every one when absent',
        how: 'argument-optional',
    },
} as const;

export type ListInput = InputOf<typeof listInput>;
export type ShowInput = InputOf<typeof showInput>;
export type NewInput = InputOf<typeof newInput>;
export type CopyInput = InputOf<typeof copyInput>;
export type EditInput = InputOf<typeof editInput>;
export type ChangeInput = InputOf<typeof changeInput>;
export type ValidateInput = InputOf<typeof validateInput>;
export type AddInput = InputOf<typeof addInput>;
export type OpenInput = InputOf<typeof openInput>;
export type RemoveInput = InputOf<typeof removeInput>;
export type UpdateInput = InputOf<typeof updateInput>;
