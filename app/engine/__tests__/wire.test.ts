import { compose } from '@spwn/core';
import type { Grounds } from '@spwn/core';
import { createSystem, realKernel } from '@spwn/core/engine/system';
import type { Files } from '@spwn/core/engine/system';
import type { Extension } from '@spwn/core/extension';
import { brick } from '@spwn/core/kernel/call/call';
import type { Meta } from '@spwn/core/kernel/call/call';
import { describe as shapeOf } from '@spwn/core/kernel/schema/described';
import { example } from '@spwn/extensions/example';

import { extensions } from '../extensions.ts';
import { program } from '../program.ts';
import { store } from '../stored.ts';

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

async function refused(): Promise<never> {
    return await Promise.reject(new Error('a proof of the wire opens nothing'));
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

// value: the declarations of the program composed over grounds whose doors refuse, with the extensions given.
function declarations(given: readonly Extension[]): readonly Meta[] {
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
    return compose({ started: { pid: 0, since: '', socket: '' } }, grounds, ...given).calls.map(
        (handler) => handler.meta(),
    );
}

// value: what the core puts on the wire with a given list of extensions: the declaration of every call that is not
// an extension's, and the documents each reads and answers as a host reads them.
function wire(given: readonly Extension[]): { readonly declared: string; readonly types: string } {
    const names = new Set(given.map((one) => one.name));
    const core = declarations(given).filter((meta) => !names.has(brick(meta)));
    return {
        declared: JSON.stringify(core),
        types: JSON.stringify(core.map((meta) => shapeOf(meta.answers))),
    };
}

describe('wire', () => {
    // invariant: the wire of the core is the same bytes with no extension and with every extension the program lists:
    // an extension adds calls of its own, and changes no document of the core.
    test('testTheWireOfTheCoreIsTheSameWithAndWithoutExtensions', () => {
        // Given - the program composed with no extension, then with every one it lists
        const bare = wire([]);

        // When - the core's part of the wire is read with them all
        const full = wire(extensions);

        // Then - the same declarations and documents, and the core declares something
        expect(full).toStrictEqual(bare);
        expect(bare.declared.length).toBeGreaterThan(100);
    });

    // invariant: the proof above bites: a call added to the program is seen on the wire.
    test('testTheWireProofSeesACallAddedToTheCore', () => {
        // Given - the core's wire with no extension
        const bare = wire([]).declared;

        // When - the program is composed with one more extension, every call of it read
        const all = JSON.stringify(declarations([example()]));

        // Then - the wire is not the same
        expect(all).not.toBe(bare);
    });
});
