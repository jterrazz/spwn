import { compose } from '@spwn/core';
import type { Grounds } from '@spwn/core';
import { createSystem } from '@spwn/core/engine/system';
import type { Files } from '@spwn/core/engine/system';
import type { Extension } from '@spwn/core/extension';
import type { Handler } from '@spwn/core/kernel/call/call';

import { extensions } from './extensions.ts';
import { program } from './program.ts';
import { store } from './stored.ts';

// invariant: a declaration opens nothing: every door of its grounds refuses, and no call it declares is ever asked.
async function refused(): Promise<never> {
    return await Promise.reject(new Error('a declaration of the program opens nothing'));
}

const closed: Files = {
    discard: refused,
    erase: refused,
    exchange: refused,
    identity: refused,
    list: refused,
    make: refused,
    move: refused,
    private: refused,
    read: refused,
    remove: refused,
    tighten: refused,
    under: refused,
    unlink: refused,
    unpack: refused,
    write: refused,
};

// invariant: the calls the shipped engine declares in a project, the program's composition as `composing` makes it
// (the core, the journal and the Library beside it, the extensions the program lists), composed over grounds whose
// doors refuse and never opened: the one list the differential and the gate of a layer read as the calls the port
// declares. A proof of the wire hands the extensions it composes in their place.
export function declared(
    kernel: Grounds['kernel'],
    listed: readonly Extension[] = extensions,
): readonly Handler[] {
    const system = createSystem(kernel);
    const composed = program({
        clock: () => new Date(0),
        data: '',
        files: refused,
        home: '',
        path: '',
        programs: system.programs,
        project: '',
        store: store(),
    });
    const grounds: Grounds = {
        beside: composed.beside,
        data: '',
        folder: refused,
        guests: [],
        home: { path: '' },
        hosting: { on: 'linux', wait: refused },
        kernel,
        project: { files: closed, path: '' },
        self: '',
        state: '',
        stores: composed.stores,
        system,
    };
    return compose({ started: { pid: 0, since: '', socket: '' } }, grounds, ...listed).calls;
}
