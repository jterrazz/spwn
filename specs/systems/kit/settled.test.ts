import { readdirSync, readFileSync } from 'node:fs';
import { join, posix, relative } from 'node:path';

import { settled } from '../__setup__/settle.ts';
import { kitFolder } from '../__setup__/systems.ts';

const tree = join(kitFolder, '..', '..');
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

function readsTheKit(file: string): boolean {
    const from = posix.dirname(relative(tree, file));
    return [...readFileSync(file, 'utf8').matchAll(importing)].some((found) =>
        posix
            .normalize(posix.join(from, found.groups?.path ?? ''))
            .startsWith('specs/systems/__setup__/'),
    );
}

describe('settled', () => {
    afterEach(settled);

    test('every test file that reads the kit settles its refusals and its worlds after each test', () => {
        // Given - every test file of the tree that imports from the kit's setup
        const readers = tests(tree).filter(readsTheKit);

        // Then - each hands settled to afterEach, and the kit's own files are among them
        expect([
            readers
                .filter((file) => !readFileSync(file, 'utf8').includes('afterEach(settled)'))
                .map((file) => relative(tree, file)),
            readers.length > 10,
        ]).toStrictEqual([[], true]);
    });
});
