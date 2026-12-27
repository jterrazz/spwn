import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    statSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix, relative } from 'node:path';

import { settled } from '../../../double/src/settle.ts';

const tree = join(import.meta.dir, '..', '..', '..', '..', '..');
const kept = new Set(['.git', '.artifacts', 'node_modules']);
const importing = /(?:^|\n)\s*(?:import|export)\b[^'"]*['"](?<path>\.[^'"]+)['"]/gu;

function tests(folder: string): string[] {
    return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
        if (entry.isDirectory()) {
            return kept.has(entry.name) ? [] : tests(join(folder, entry.name));
        }
        return /\.(?:spec|test)\.ts$/u.test(entry.name) ? [join(folder, entry.name)] : [];
    });
}

// value: a source with its comments taken out, so a line a comment holds is no code.

const sources = new Map<string, string>();

function code(file: string): string {
    const known = sources.get(file);
    if (known !== undefined) {
        return known;
    }
    const source = readFileSync(file, 'utf8')
        .replaceAll(/\/\*[\s\S]*?\*\//gu, '')
        .replaceAll(/(?<kept>^|[^:])\/\/[^\n]*/gu, '$<kept>');
    sources.set(file, source);
    return source;
}

const packaged =
    /(?:(?:^|\n)\s*(?:import|export)\b[^'"=]*|\bimport\s*\(\s*)['"]@spwn\/test\/(?:cases|data|double|bin)(?:\/[^'"]*)?['"]/u;

// invariant: a file reaches the system when it imports @spwn/test/double by its name, statically or at run time, or a file of
// packages/test/double/src/, or imports a file of the repository that does, however far down; a file outside the repository's own
// sources ends the walk, and so does a specification that composes its machines through the systems' services, whose
// chain settles them; a specification that composes one any other way is walked as any file.

const servicesImport = /['"](?:@spwn\/test\/systems|(?:\.{1,2}\/)+double\/src\/services\.ts)['"]/u;

type Facts = {
    readonly composes: boolean;
    readonly packaged: boolean;
    readonly paths: readonly string[];
};

const facts = new Map<string, Facts | undefined>();

// value: what the walk asks of a file, read once however many tests reach it; none for a path that is no file.
function factsOf(file: string): Facts | undefined {
    if (!facts.has(file)) {
        facts.set(file, read(file));
    }
    return facts.get(file);
}

function read(file: string): Facts | undefined {
    if (statSync(file, { throwIfNoEntry: false })?.isFile() !== true) {
        return undefined;
    }
    const source = code(file);
    return {
        composes: file.endsWith('.specification.ts') && servicesImport.test(source),
        packaged: packaged.test(source),
        paths: Array.from(source.matchAll(importing), (found) =>
            join(dirname(file), found.groups?.path ?? ''),
        ),
    };
}

function reaches(root: string, file: string, seen = new Set<string>()): boolean {
    const known = seen.has(file) ? undefined : factsOf(file);
    if (known === undefined || known.composes) {
        return false;
    }
    seen.add(file);
    if (known.packaged) {
        return true;
    }
    return known.paths.some((reached) => {
        const named = posix.normalize(relative(root, reached));
        return (
            named.startsWith('packages/test/double/src/') ||
            (!named.startsWith('..') && reaches(root, reached, seen))
        );
    });
}

const specified = /['"](?<path>\.[^'"]*\.specification\.ts)['"]/u;

// value: whether a test file runs on a specification that composes its machines through the systems' services: its
// chain settles them after each test, whatever helper of the test reaches the system's sources.
function chained(file: string): boolean {
    const path = specified.exec(code(file))?.groups?.path;
    if (path === undefined) {
        return false;
    }
    const specification = join(dirname(file), path);
    return existsSync(specification) && servicesImport.test(code(specification));
}

function readersOf(root: string): string[] {
    sources.clear();
    facts.clear();
    return tests(root).filter((file) => reaches(root, file));
}

function unsettled(root: string, readers = readersOf(root)): string[] {
    return readers
        .filter((file) => !chained(file) && !code(file).includes('afterEach(settled)'))
        .map((file) => relative(root, file));
}

describe('settled', () => {
    afterEach(settled);

    test('every test file that reads the system settles its refusals and its bins after each test', () => {
        // Given - every test file of the tree that reaches the system's setup
        const readers = readersOf(tree);

        // Then - each hands settled to afterEach, and the system's own files are among them
        expect([unsettled(tree, readers), readers.length > 10]).toStrictEqual([[], true]);
    });

    test('a test file that reaches the system through a wrapper, or settles in a comment alone, is named', () => {
        // Given - a tree whose two tests reach the system through a wrapper, one settling in a comment, one in code
        const root = mkdtempSync(join(tmpdir(), 'settled-'));
        mkdirSync(join(root, 'packages', 'test', 'double', 'src'), { recursive: true });
        mkdirSync(join(root, 'specs'));
        writeFileSync(
            join(root, 'packages', 'test', 'double', 'src', 'held-systems.ts'),
            'export const system = 1;\n',
        );
        writeFileSync(
            join(root, 'specs', 'wrap.ts'),
            "export { system } from '../packages/test/double/src/held-systems.ts';\n",
        );
        writeFileSync(
            join(root, 'specs', 'commented.test.ts'),
            "import { system } from './wrap.ts';\n// afterEach(settled);\n",
        );
        writeFileSync(
            join(root, 'specs', 'settles.test.ts'),
            "import { system } from './wrap.ts';\nafterEach(settled);\n",
        );
        const named = unsettled(root);
        rmSync(root, { force: true, recursive: true });

        // Then - the one that settles in a comment alone is named
        expect(named).toStrictEqual(['specs/commented.test.ts']);
    });

    test('a spec on a specification that composes its machine outside the systems is named, one on the systems is not', () => {
        // Given - two specifications, one composing by @spwn/test/double, one by @spwn/test/systems, each with a spec that never settles
        const root = mkdtempSync(join(tmpdir(), 'settled-'));
        mkdirSync(join(root, 'specs', 'held'), { recursive: true });
        writeFileSync(
            join(root, 'specs', 'bare.specification.ts'),
            "import { composeMachine } from '@spwn/test/double';\n",
        );
        writeFileSync(
            join(root, 'specs', 'chained.specification.ts'),
            "import { ubuntu } from '@spwn/test/systems';\n",
        );
        writeFileSync(
            join(root, 'specs', 'held', 'bare.spec.ts'),
            "import { integration } from '../bare.specification.ts';\n",
        );
        writeFileSync(
            join(root, 'specs', 'held', 'chained.spec.ts'),
            "import { integration } from '../chained.specification.ts';\n",
        );
        const named = unsettled(root);
        rmSync(root, { force: true, recursive: true });

        // Then - the spec of the bare one alone is named
        expect(named).toStrictEqual(['specs/held/bare.spec.ts']);
    });

    test('a test file that reaches the system by the name of its package, and never settles, is named', () => {
        // Given - an extension's test that imports @spwn/test/double and hands nothing to afterEach
        const root = mkdtempSync(join(tmpdir(), 'settled-'));
        mkdirSync(join(root, 'packages/extensions/machines/bells'), { recursive: true });
        writeFileSync(
            join(root, 'packages/extensions/machines/bells', 'bells.test.ts'),
            "import { composeMachine } from '@spwn/test/double';\n",
        );
        const named = unsettled(root);
        rmSync(root, { force: true, recursive: true });

        // Then - it is named
        expect(named).toStrictEqual(['packages/extensions/machines/bells/bells.test.ts']);
    });

    test('a test file that imports the system by its name at run time, and never settles, is named', () => {
        // Given - an extension's test that loads @spwn/test/double by a dynamic import and hands nothing to afterEach
        const root = mkdtempSync(join(tmpdir(), 'settled-'));
        mkdirSync(join(root, 'packages/extensions/machines/bells'), { recursive: true });
        writeFileSync(
            join(root, 'packages/extensions/machines/bells', 'late.test.ts'),
            "const system = await import('@spwn/test/double');\n",
        );
        const named = unsettled(root);
        rmSync(root, { force: true, recursive: true });

        // Then - it is named
        expect(named).toStrictEqual(['packages/extensions/machines/bells/late.test.ts']);
    });
});
