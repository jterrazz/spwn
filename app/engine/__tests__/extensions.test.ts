import { realKernel } from '@spwn/core/engine/system';
import type { Extension } from '@spwn/core/extension';
import { brick } from '@spwn/core/kernel/call/call';
import { describe as shapeOf } from '@spwn/core/kernel/schema/described';
import { example } from '@spwn/extensions/example';

import { declared, refused } from '../declared.ts';
import { extensions } from '../extensions.ts';

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: what the core puts on the wire with a given list of extensions: the declaration of every call that is not
// an extension's, and the documents each reads and answers as a host reads them.
function wire(given: readonly Extension[]): { readonly declared: string; readonly types: string } {
    const names = new Set(given.map((one) => one.name));
    const core = declared(kernel, refused, given)
        .map((handler) => handler.meta())
        .filter((meta) => !names.has(brick(meta)));
    return {
        declared: JSON.stringify(core),
        types: JSON.stringify(core.map((meta) => [shapeOf(meta.reads), shapeOf(meta.answers)])),
    };
}

describe('extensions', () => {
    // invariant: the wire of the core is the same bytes with no extension and with every extension the program lists:
    // an extension adds calls of its own, and changes no document of the core.
    test('testTheWireOfTheCoreIsTheSameWithAndWithoutExtensions', () => {
        // Given - the program composed with no extension
        const bare = wire([]);

        // When - the core's part of the wire is read with every extension the program lists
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
        const all = JSON.stringify(
            declared(kernel, refused, [example()]).map((handler) => handler.meta()),
        );

        // Then - the wire is not the same
        expect(all).not.toBe(bare);
    });
});
