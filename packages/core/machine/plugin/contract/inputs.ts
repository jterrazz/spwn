import type { InputOf } from '../../../kernel/call/call.ts';
import { attended } from './allow.ts';

export const listInput = {
    all: { help: 'unfold every group', how: 'switch' },
} as const;

export const showInput = {
    plugin: { help: 'a Library name', how: 'argument' },
} as const;

export const pluginsInput = {
    plugin: { help: 'Library names', how: 'words' },
} as const;

export const installInput = {
    plugin: { help: 'Library names', how: 'words' },
    // value: the digest of the plan a person read, which `plugins plan` answers; null when none was read, and then the
    // install carries the plan it reads, as the command line's does.
    seen: {
        held: 'optional',
        help: 'the digest of the plan you read; only that plan runs, and the install is refused when the plan is no longer that one',
        how: 'flag',
    },
    attended,
} as const;

export const removeInput = {
    plugin: { help: 'Library names', how: 'words' },
    // value: the digest a plan of the removal answers when it runs a script; null when none was read.
    seen: {
        held: 'optional',
        help: 'the digest of the plan you read; only that plan runs, and the removal is refused when the plan is no longer that one',
        how: 'flag',
    },
} as const;

export const updateInput = {
    plugin: { held: 'optional', help: 'only these', how: 'words' },
    manager: {
        help: 'update everything one manager holds, every key it answers to: `brew` is formulae and casks, `cask` casks alone; not with names',
        how: 'flag',
    },
} as const;

export const moveInput = {
    plugin: { help: 'a Library name', how: 'argument' },
    to: {
        help: 'the manager to move to, any key it answers to: `brew` is a formula or a cask, `cask` a cask alone',
        how: 'flag',
    },
} as const;

// value: the folder of an import, a path of the Mac that answers: the call is not far, so no paired Mac asks it.
export const importInput = {
    folder: {
        help: 'a folder below your home that holds no draft yet, made when it is not there: the draft Machinefile and the list to sort are written in it, and nothing anywhere else',
        how: 'argument',
        path: true,
    },
} as const;

export type ListInput = InputOf<typeof listInput>;
export type ShowInput = InputOf<typeof showInput>;
export type PluginsInput = InputOf<typeof pluginsInput>;
export type InstallInput = InputOf<typeof installInput>;
export type RemoveInput = InputOf<typeof removeInput>;
export type UpdateInput = InputOf<typeof updateInput>;
export type MoveInput = InputOf<typeof moveInput>;
export type ImportInput = InputOf<typeof importInput>;
