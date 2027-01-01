import { compose } from '@spwn/core';
import type { Grounds } from '@spwn/core';
import { createSystem } from '@spwn/core/engine/system';
import type { Files } from '@spwn/core/engine/system';
import type { Extension } from '@spwn/core/extension';
import type { Handler } from '@spwn/core/kernel/call/call';
import { unread } from '@spwn/primitives/library';

import { extensions } from './extensions.ts';
import { program } from './program.ts';
import { store } from './stored.ts';

export { standing } from './extensions.ts';

// value: a door of the grounds a declaration composes over, asked by its name: one that refuses, or a proof's recorder.
export type Door = (name: string) => Promise<never>;

// invariant: a declaration opens nothing: every door of its grounds refuses, and no call it declares is ever asked.
export async function refused(): Promise<never> {
    return await Promise.reject(new Error('a declaration of the program opens nothing'));
}

// value: the doors of a project's files, each the declaration's door asked by its name.
function closedBy(door: Door): Files {
    const of = (name: string) => async () => await door(name);
    return {
        digest: of('digest'),
        discard: of('discard'),
        erase: of('erase'),
        exchange: of('exchange'),
        folderMode: of('folderMode'),
        identity: of('identity'),
        list: of('list'),
        make: of('make'),
        move: of('move'),
        pour: of('pour'),
        private: of('private'),
        read: of('read'),
        remove: of('remove'),
        stream: of('stream'),
        tail: of('tail'),
        tighten: of('tighten'),
        under: of('under'),
        unlink: of('unlink'),
        unpack: of('unpack'),
        write: of('write'),
    };
}

// value: the calls the port declares; a proof of the wire hands the extensions it composes in their place.
export function declared(
    kernel: Grounds['kernel'],
    door: Door = refused,
    listed: readonly Extension[] = extensions,
): readonly Handler[] {
    return declaring(kernel, door, listed).calls;
}

export function declaredLogSources(kernel: Grounds['kernel']): readonly string[] {
    return declaring(kernel, refused, extensions).logSources;
}

// value: the acts of the program's pages, which `make generate` writes for the desktop's process to let through.
export function declaredActs(kernel: Grounds['kernel'], door: Door = refused): readonly string[] {
    return declaring(kernel, door, extensions).acts;
}

// value: the memory of the whole program, where every store the program declares can be named: what reads it with no
// engine and what opens it, each in the folder it is handed.
export function declaredCore(
    kernel: Grounds['kernel'],
): Pick<ReturnType<typeof compose>, 'recall' | 'remember'> {
    return declaring(kernel, refused, extensions);
}

// invariant: the program as the shipped engine declares it in a project, the composition `composing` makes (the core,
// the journal and the Library beside it, the extensions the program lists), composed over grounds whose doors refuse
// and never opened: its calls are the one list the replay and the ledger read as the
// calls the port declares, and its acts the ones its pages declare, the core parts', the extensions' and the lists'
// beside them, the Library's among them.
function declaring(
    kernel: Grounds['kernel'],
    door: Door,
    listed: readonly Extension[],
): ReturnType<typeof compose> {
    const system = createSystem(kernel);
    const composed = program({
        clock: () => new Date(0),
        data: '',
        files: async () => await door('files'),
        home: '',
        path: '',
        programs: system.programs,
        project: '',
        store: store(),
        visited: async () => await door('files'),
    });
    const grounds: Grounds = {
        beside: composed.beside,
        data: '',
        folder: async () => await door('folder'),
        guests: [],
        home: { path: '' },
        hosting: {
            now: () => 0,
            on: 'linux',
            pace: async () => await door('wait'),
            wait: async () => await door('wait'),
        },
        kernel,
        lists: composed.lists,
        project: { files: closedBy(door), path: '' },
        self: '',
        state: '',
        stores: composed.stores,
        system,
        unread,
    };
    return compose({ started: { pid: 0, since: '', socket: '' } }, grounds, ...listed);
}
