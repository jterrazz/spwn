import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

import { onBase } from '../../__setup__/branch.ts';
import { apis, emit, marked, root } from './__setup__/emit.ts';
import { isAlias } from './__setup__/literals.ts';
import { markModule } from './__setup__/mark.ts';

const emitted = apis.map((api) => emit(api));
const twinsFile = 'specs/architecture/surface/twins.txt';

// value: the names the two faces of the extension API both export, each with whether it is one declaration.
function twinsOf(
    faces: readonly string[],
): readonly { readonly name: string; readonly same: boolean }[] {
    const paths = faces.map((face) => join(root, face));
    const parsed = ts.getParsedCommandLineOfConfigFile(
        join(root, 'core/tsconfig.json'),
        {},
        {
            ...ts.sys,
            onUnRecoverableConfigFileDiagnostic: () => undefined,
        },
    );
    const program = ts.createProgram(paths, parsed?.options ?? {});
    const checker = program.getTypeChecker();
    const [first, second] = paths.map((path) => {
        const source = program.getSourceFile(path);
        const module = source === undefined ? undefined : checker.getSymbolAtLocation(source);
        const exported = module === undefined ? [] : checker.getExportsOfModule(module);
        return new Map(
            exported.map((symbol) => [
                symbol.name,
                isAlias(symbol) ? checker.getAliasedSymbol(symbol) : symbol,
            ]),
        );
    });
    return [...(first ?? new Map<string, ts.Symbol>()).entries()]
        .filter(([name]) => second?.has(name) === true)
        .map(([name, symbol]) => ({ name, same: second?.get(name) === symbol }))
        .toSorted((a, b) => a.name.localeCompare(b.name));
}

// value: the names `twins.txt` lists, one a line.
function listed(text: string): readonly string[] {
    return text.split('\n').filter((line) => line !== '');
}

describe('surface', () => {
    test('each api.txt is the surface its API emits, byte for byte', () => {
        // Given - the surfaces committed beside each API
        const committed = apis.map((api) =>
            readFileSync(join(root, api.folder, 'api.txt'), 'utf8'),
        );

        // Then - each is the one emitted
        expect(committed).toStrictEqual(emitted);
    }, 60_000);

    test('a surface opens with its faces, and carries no number line', () => {
        // Given - the two surfaces emitted

        // Then - each opens with its first face, and no line of it is a number of the API
        expect(emitted.map((surface) => surface.split('\n')[0])).toStrictEqual([
            'face core/extension/index.ts',
            'face core/plugin/plugin.ts',
        ]);
        expect(emitted.map((surface) => /^api: /mu.test(surface))).toStrictEqual([false, false]);
    });

    test('the mark of the extension API is the hash of its api.txt, and its surface does not carry it', () => {
        // Given - the surface emitted for the extension API, and the module of its mark as it is committed
        const surface = emitted[apis.findIndex((api) => api.folder === marked.folder)] ?? '';
        const committed = readFileSync(join(root, marked.file), 'utf8');

        // Then - the module is the one written from that surface, which declares the mark a text and no literal
        expect(committed).toBe(markModule(surface));
        expect([
            surface.includes('export declare const mark: string;'),
            /sha256:[0-9a-f]{64}/u.test(surface),
        ]).toStrictEqual([true, false]);
    });

    test('a name both faces of the extension API export is one declaration, or a twin twins.txt lists', () => {
        // Given - the names both faces export, and the list of twins
        const twins = twinsOf(['core/extension/index.ts', 'core/extension/display.ts']);
        const kept = listed(readFileSync(join(root, twinsFile), 'utf8'));

        // Then - every twin that is two declarations is listed, and every line names one
        expect(twins.filter((one) => !one.same).map((one) => one.name)).toStrictEqual([...kept]);
    }, 60_000);

    test('twins.txt only shrinks from the base branch: a line the base does not list is refused', () => {
        // Given - the list here, and the one of the base branch once it has one, a clone without the base a failure
        const kept = listed(readFileSync(join(root, twinsFile), 'utf8'));
        const shown = onBase(twinsFile);
        const base = shown === undefined ? kept : listed(shown);

        // Then - each line here is a line of the base
        expect(kept.filter((name) => !base.includes(name))).toStrictEqual([]);
    });
});
