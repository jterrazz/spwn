import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

import { onBase } from '../../__setup__/branch.ts';
import { apis, emit, numberOf, refused, root } from './__setup__/emit.ts';
import { isAlias } from './__setup__/literals.ts';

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

    test('each surface opens with the number its API says: 38 for extensions, 10 for plugins', () => {
        // Given - the two surfaces emitted

        // Then - each says its number first
        expect(emitted.map((surface) => numberOf(surface))).toStrictEqual([38, 10]);
    });

    test('a surface that changed under the number it had is refused, and a raised number or the Go surface is not', () => {
        // Given - a surface, the same with one line more, the same raised, and the Go's surface at the same number
        const before = 'api: 31\n\nface core/extension/index.ts\n    Call\n';
        const changed = `${before}    Check\n`;
        const raised = changed.replace('api: 31', 'api: 32');
        const go = 'api: 31\n\nconst (\n\tAsArgument\tPlace\t= "argument"\n)\n';
        const file = 'core/extension/api.txt';

        // Then - only the change under the same number is refused, in a sentence; the Go's is replaced once
        expect([
            refused(before, changed, file),
            refused(before, raised, file),
            refused(before, before, file),
            refused(go, changed, file),
        ]).toStrictEqual([
            `${file}: the surface changed and its number is still 31: raise \`api\` with the change`,
            undefined,
            undefined,
            undefined,
        ]);
    });

    test('a name both faces of the extension API export is one declaration, or a twin twins.txt lists', () => {
        // Given - the names both faces export, and the list of twins
        const twins = twinsOf(['core/extension/index.ts', 'core/extension/display.ts']);
        const kept = listed(readFileSync(join(root, twinsFile), 'utf8'));

        // Then - every twin that is two declarations is listed, and every line names one
        expect(twins.filter((one) => !one.same).map((one) => one.name)).toStrictEqual([...kept]);
    }, 60_000);

    test('no surface changed from the base branch under the number the base gave it, whatever the tree holds', () => {
        // Given - each surface emitted, and the one of the base branch, a clone without the base being a failure
        const based = apis.map((api, at) => {
            const file = join(api.folder, 'api.txt');
            return refused(onBase(file), emitted[at] ?? '', file);
        });

        // Then - none is refused
        expect(based).toStrictEqual(apis.map(() => undefined));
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
