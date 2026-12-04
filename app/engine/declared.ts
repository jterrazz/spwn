import { compose } from '@spwn/core';
import type { Grounds } from '@spwn/core';
import { createSystem } from '@spwn/core/engine/system';
import type { Files } from '@spwn/core/engine/system';
import type { Handler } from '@spwn/core/kernel/call/call';

import { extensions } from './extensions.ts';
import { program } from './program.ts';
import { store } from './stored.ts';

// value: a door of the grounds a declaration composes over, asked by its name: one that refuses, or a proof's recorder.
export type Door = (name: string) => Promise<never>;

// invariant: a declaration opens nothing: every door of its grounds refuses, and no call it declares is ever asked.
async function refused(): Promise<never> {
    return await Promise.reject(new Error('a declaration of the program opens nothing'));
}

// value: the doors of a project's files, each the declaration's door asked by its name.
function closedBy(door: Door): Files {
    const of = (name: string) => async () => await door(name);
    return {
        discard: of('discard'),
        erase: of('erase'),
        exchange: of('exchange'),
        identity: of('identity'),
        list: of('list'),
        make: of('make'),
        move: of('move'),
        private: of('private'),
        read: of('read'),
        remove: of('remove'),
        tighten: of('tighten'),
        under: of('under'),
        unlink: of('unlink'),
        unpack: of('unpack'),
        write: of('write'),
    };
}

// invariant: the calls the shipped engine declares in a project, the program's composition as `composing` makes it
// (the core, the journal and the Library beside it, the extensions the program lists), composed over grounds whose
// doors refuse and never opened: the one list the differential, the replay, the ledger and the gate of a layer read as
// the calls the port declares.
export function declared(kernel: Grounds['kernel'], door: Door = refused): readonly Handler[] {
    return declaring(kernel, door).calls;
}

// value: the acts the pages of the program declare, its core parts' and its extensions', as the same declaration
// composes them: what `make generate` writes for the desktop's process to let through.
export function declaredActs(kernel: Grounds['kernel'], door: Door = refused): readonly string[] {
    return declaring(kernel, door).acts;
}

function declaring(kernel: Grounds['kernel'], door: Door): ReturnType<typeof compose> {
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
    });
    const grounds: Grounds = {
        beside: composed.beside,
        data: '',
        folder: async () => await door('folder'),
        guests: [],
        home: { path: '' },
        hosting: { on: 'linux', wait: async () => await door('wait') },
        kernel,
        project: { files: closedBy(door), path: '' },
        self: '',
        state: '',
        stores: composed.stores,
        system,
    };
    return compose({ started: { pid: 0, since: '', socket: '' } }, grounds, ...extensions);
}
