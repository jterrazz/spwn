import type { InputOf } from '../../../kernel/call/call.ts';

export const listInput = {
    all: { help: 'unfold every group', how: 'switch' },
} as const;

export const showInput = {
    plugin: { help: 'a Library name', how: 'argument' },
} as const;

export const pluginsInput = {
    plugin: { help: 'Library names', how: 'words' },
} as const;

export const updateInput = {
    plugin: { held: 'optional', help: 'only these', how: 'words' },
    manager: { help: 'update everything one installer holds; not with names', how: 'flag' },
} as const;

export const moveInput = {
    plugin: { help: 'a Library name', how: 'argument' },
    to: { help: 'the method to move to', how: 'flag' },
} as const;

export type ListInput = InputOf<typeof listInput>;
export type ShowInput = InputOf<typeof showInput>;
export type PluginsInput = InputOf<typeof pluginsInput>;
export type UpdateInput = InputOf<typeof updateInput>;
export type MoveInput = InputOf<typeof moveInput>;
