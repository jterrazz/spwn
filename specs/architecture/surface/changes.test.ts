import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { apis, emit, root } from './__setup__/emit.ts';
import type { Api, Overlay } from './__setup__/emit.ts';

function extensionApi(): Api {
    const api = apis.find((one) => one.folder === 'packages/core/extension');
    if (api === undefined) {
        throw new Error('no extension API');
    }
    return api;
}

const extension = extensionApi();
const tree = emit(extension);

// value: a file of the tree with one text replaced, refused when the text is not in it, so no fixture is vacuous.
function patched(path: string, from: string, to: string): Overlay {
    const text = readFileSync(join(root, path), 'utf8');
    if (!text.includes(from)) {
        throw new Error(`${path} holds no \`${from}\``);
    }
    return { [path]: text.replace(from, to) };
}

// value: the lines of the surface emitted with a change that the tree's surface does not hold, and the reverse.
function moved(overlay: Overlay): {
    readonly added: readonly string[];
    readonly removed: readonly string[];
} {
    const before = tree.split('\n');
    const after = emit(extension, overlay).split('\n');
    return {
        added: after.filter((line) => !before.includes(line)),
        removed: before.filter((line) => !after.includes(line)),
    };
}

// value: the line under the declaration of the grant of the home's files: its literal.
function homeLiteral(surface: string): string {
    return surface.split('export declare const homeFiles: Grant;\n')[1]?.split('\n')[0] ?? '';
}

describe('changes', () => {
    test('a value of the API whose type inference alone knows is refused before anything is emitted', () => {
        // Given - a concept file exporting a list whose type no annotation says
        const loose = patched(
            'packages/core/extension/concepts.ts',
            'export type Check = {\n',
            'export const loose = [1].map((n) => n);\n\nexport type Check = {\n',
        );

        // Then - the emitter refuses it under isolatedDeclarations, naming the place
        expect(() => emit(extension, loose)).toThrow(
            'the API is not written for isolatedDeclarations:\npackages/core/extension/concepts.ts:',
        );
    }, 60_000);

    test('(g) a removed export changes api.txt', () => {
        // Given - the face without the names of the scope of a handle
        const change = moved(
            patched('packages/core/extension/index.ts', "export * from './scoped.ts';\n", ''),
        );

        // Then - the face's line of a name it gave is gone
        expect(change.removed).toContain('    Missed  packages/core/extension/scoped.ts');
    }, 60_000);

    test('(g) a narrowed parameter changes api.txt', () => {
        // Given - remember taking a text where it took any document
        const change = moved(
            patched('packages/core/extension/bind.ts', 'document: unknown,', 'document: string,'),
        );

        // Then - its declaration moves with it
        expect(change.added).toContain(
            'export declare function remember(context: Context, machine: Machine, history: string, document: string): Promise<void>;',
        );
    }, 60_000);

    test('(g) a new required field changes api.txt', () => {
        // Given - a check that must say its owner
        const change = moved(
            patched(
                'packages/core/extension/concepts.ts',
                'export type Check = {\n',
                'export type Check = {\n    readonly owner: string;\n',
            ),
        );

        // Then - the field is a line of the surface
        expect(change.added).toContain('    readonly owner: string;');
    }, 60_000);

    test('(g) a changed literal changes api.txt', () => {
        // Given - the grant of the home's files said as the grant of the host's
        const after = emit(
            extension,
            patched(
                'packages/core/extension/extension.ts',
                "homeFiles: Grant = 'home-files'",
                "homeFiles: Grant = 'host-files'",
            ),
        );

        // Then - the literal under the const moves, though its type does not
        expect([homeLiteral(tree), homeLiteral(after)]).toStrictEqual([
            '    = "home-files"',
            '    = "host-files"',
        ]);
    }, 60_000);

    test('(g) a changed field of a kernel type the API gives again changes api.txt', () => {
        // Given - the declaration of a call, a type of the kernel, whose example becomes a list
        const change = moved(
            patched(
                'packages/core/kernel/call/declaration.ts',
                'readonly example: string;',
                'readonly example: readonly string[];',
            ),
        );

        // Then - the kernel's field moves in the surface of the extension API
        expect(change.added).toContain('    readonly example: readonly string[];');
    }, 60_000);
});
