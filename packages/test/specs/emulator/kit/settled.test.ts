import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix, relative } from 'node:path';

import { settled } from '../../../double/src/settle.ts';

const tree = join(import.meta.dir, '..', '..', '..', '..', '..');
const kept = new Set(['.git', '.artifacts', 'node_modules', '__legacy__']);
const importing = /(?:^|\n)\s*(?:import|export)\b[^'"]*['"](?<path>\.[^'"]+)['"]/gu;

function tests(folder: string): string[] {
    return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
        if (entry.isDirectory()) {
            return kept.has(entry.name) ? [] : tests(join(folder, entry.name));
        }
        return entry.name.endsWith('.test.ts') ? [join(folder, entry.name)] : [];
    });
}

// value: a source with its comments taken out, so a line a comment holds is no code.

function code(file: string): string {
    return readFileSync(file, 'utf8')
        .replaceAll(/\/\*[\s\S]*?\*\//gu, '')
        .replaceAll(/(?<kept>^|[^:])\/\/[^\n]*/gu, '$<kept>');
}

const packaged =
    /(?:(?:^|\n)\s*(?:import|export)\b[^'"=]*|\bimport\s*\(\s*)['"]@spwn\/test\/(?:cases|data|double|shim)(?:\/[^'"]*)?['"]/u;

// invariant: a file reaches the kit when it imports @spwn/test/double by its name, statically or at run time, or a file of
// packages/test/double/src/, or imports a file of the repository that does, however far down; a file outside the repository's own
// sources ends the walk.

function reaches(root: string, file: string, seen = new Set<string>()): boolean {
    if (seen.has(file) || !existsSync(file)) {
        return false;
    }
    seen.add(file);
    if (packaged.test(code(file))) {
        return true;
    }
    return [...code(file).matchAll(importing)].some((found) => {
        const reached = join(dirname(file), found.groups?.path ?? '');
        const named = posix.normalize(relative(root, reached));
        return (
            named.startsWith('packages/test/double/src/') ||
            (!named.startsWith('..') && reaches(root, reached, seen))
        );
    });
}

function unsettled(root: string): string[] {
    return tests(root)
        .filter((file) => reaches(root, file) && !code(file).includes('afterEach(settled)'))
        .map((file) => relative(root, file));
}

describe('settled', () => {
    afterEach(settled);

    test('every test file that reads the kit settles its refusals and its worlds after each test', () => {
        // Given - every test file of the tree that reaches the kit's setup
        const readers = tests(tree).filter((file) => reaches(tree, file));

        // Then - each hands settled to afterEach, and the kit's own files are among them
        expect([unsettled(tree), readers.length > 10]).toStrictEqual([[], true]);
    });

    test('a test file that reaches the kit through a wrapper, or settles in a comment alone, is named', () => {
        // Given - a tree whose two tests reach the kit through a wrapper, one settling in a comment, one in code
        const root = mkdtempSync(join(tmpdir(), 'settled-'));
        mkdirSync(join(root, 'packages', 'test', 'double', 'src'), { recursive: true });
        mkdirSync(join(root, 'specs'));
        writeFileSync(
            join(root, 'packages', 'test', 'double', 'src', 'kit.ts'),
            'export const kit = 1;\n',
        );
        writeFileSync(
            join(root, 'specs', 'wrap.ts'),
            "export { kit } from '../packages/test/double/src/kit.ts';\n",
        );
        writeFileSync(
            join(root, 'specs', 'commented.test.ts'),
            "import { kit } from './wrap.ts';\n// afterEach(settled);\n",
        );
        writeFileSync(
            join(root, 'specs', 'settles.test.ts'),
            "import { kit } from './wrap.ts';\nafterEach(settled);\n",
        );
        const named = unsettled(root);
        rmSync(root, { force: true, recursive: true });

        // Then - the one that settles in a comment alone is named
        expect(named).toStrictEqual(['specs/commented.test.ts']);
    });

    test('a test file that reaches the kit by the name of its package, and never settles, is named', () => {
        // Given - an extension's test that imports @spwn/test/double and hands nothing to afterEach
        const root = mkdtempSync(join(tmpdir(), 'settled-'));
        mkdirSync(join(root, 'extensions', 'bells'), { recursive: true });
        writeFileSync(
            join(root, 'extensions', 'bells', 'bells.test.ts'),
            "import { createMachine } from '@spwn/test/double';\n",
        );
        const named = unsettled(root);
        rmSync(root, { force: true, recursive: true });

        // Then - it is named
        expect(named).toStrictEqual(['extensions/bells/bells.test.ts']);
    });

    test('a test file that imports the kit by its name at run time, and never settles, is named', () => {
        // Given - an extension's test that loads @spwn/test/double by a dynamic import and hands nothing to afterEach
        const root = mkdtempSync(join(tmpdir(), 'settled-'));
        mkdirSync(join(root, 'extensions', 'bells'), { recursive: true });
        writeFileSync(
            join(root, 'extensions', 'bells', 'late.test.ts'),
            "const kit = await import('@spwn/test/double');\n",
        );
        const named = unsettled(root);
        rmSync(root, { force: true, recursive: true });

        // Then - it is named
        expect(named).toStrictEqual(['extensions/bells/late.test.ts']);
    });
});
