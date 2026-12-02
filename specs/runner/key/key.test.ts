import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { fixedKey, toolchain } from '../__setup__/facts.ts';
import { graphOf, inputsFor } from '../__setup__/inputs.ts';
import type { Scope } from '../__setup__/inputs.ts';
import { repository } from '../__setup__/repository.ts';
import type { Repository } from '../__setup__/repository.ts';
import { lookup, record } from '../__setup__/store.ts';
import { digestOf, treeOf } from '../__setup__/tree.ts';

// value: a tree of four bricks: `core/a` needs `core/b`, which needs `core/c`; `core/d` needs none; and what no brick
// holds: a page, the lockfile, the pinned Bun.
const files = {
    '.bun-version': '1.4.5\n',
    'core/a/a.ts': 'export const a = 1;\n',
    'core/a/brick.yaml': 'brick: a\nneeds:\n    - core/b\n',
    'core/b/b.ts': 'export const b = 1;\n',
    'core/b/brick.yaml': 'brick: b\nneeds:\n    - core/c\n',
    'core/c/brick.yaml': 'brick: c\nneeds: []\n',
    'core/c/c.ts': 'export const c = 1;\n',
    'core/d/brick.yaml': 'brick: d\n',
    'core/d/d.ts': 'export const d = 1;\n',
    'docs/page.md': 'words\n',
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
};

const brickA: Scope = { kind: 'brick', path: 'core/a' };
const brickC: Scope = { kind: 'brick', path: 'core/c' };
const wholeTree: Scope = { kind: 'tree' };

const made: string[] = [];

afterEach(() => {
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

function repo(): Repository {
    const one = repository(files);
    made.push(one.root);
    return one;
}

function digest(one: Repository, scope: Scope): string {
    const tree = treeOf(one.root);
    return digestOf(tree, inputsFor(scope, graphOf(one.root, tree), tree));
}

function fixed(one: Repository): string {
    return fixedKey(toolchain(one.root, treeOf(one.root)), 'suite', ['make', 'x']);
}

describe('key', () => {
    test('reruns a brick when a brick in its transitive needs changes', () => {
        // Given - the key of the brick that needs b, which needs c
        const one = repo();
        const before = digest(one, brickA);

        // When - c, two needs away, changes by one byte
        one.commit({ 'core/c/c.ts': 'export const c = 2;\n' });

        // Then - the key moved
        expect(digest(one, brickA)).not.toBe(before);
    });

    test('reuses a brick when an unrelated brick changes, and when a brick that needs it does', () => {
        // Given - the key of c
        const one = repo();
        const before = digest(one, brickC);

        // When - d, which c never needs, changes, and a, which needs c, changes
        one.commit({
            'core/a/a.ts': 'export const a = 2;\n',
            'core/d/d.ts': 'export const d = 2;\n',
        });

        // Then - the key of c is the same
        expect(digest(one, brickC)).toBe(before);
    });

    test('reuses a suite of the whole tree when a page of docs changes, and reruns it when code does', () => {
        // Given - the key of the whole tree
        const one = repo();
        const before = digest(one, wholeTree);

        // When - a page of docs changes, then a file of a brick
        one.commit({ 'docs/page.md': 'other words\n' });
        const afterDocs = digest(one, wholeTree);
        one.commit({ 'core/d/d.ts': 'export const d = 2;\n' });

        // Then - the page left the key, the code moved it
        expect([afterDocs === before, digest(one, wholeTree) === before]).toStrictEqual([
            true,
            false,
        ]);
    });

    test('reruns every suite when the lockfile or the pinned Bun changes', () => {
        // Given - the fixed key of every suite
        const one = repo();
        const keys = [fixed(one)];

        // When - the lockfile changes, then the pinned Bun
        one.commit({ 'pnpm-lock.yaml': 'lockfileVersion: 10\n' });
        keys.push(fixed(one));
        one.commit({ '.bun-version': '1.4.6\n' });
        keys.push(fixed(one));

        // Then - each change moved the key
        expect(new Set(keys).size).toBe(3);
    });

    test('keeps a pass of a brick across a change nothing of it needs, and drops it on one it needs', () => {
        // Given - a pass of brick a, kept
        const one = repo();
        const store = mkdtempSync(join(tmpdir(), 'runner-key-'));
        made.push(store);
        const shelf = { fixed: fixed(one), store, suite: 'brick/core/a' };
        const tree = treeOf(one.root);
        record(shelf, tree, {
            inputs: inputsFor(brickA, graphOf(one.root, tree), tree),
            passed: true,
            seconds: 7,
        });

        // When - an unrelated brick changes, then a need of a
        one.commit({ 'core/d/d.ts': 'export const d = 2;\n' });
        const afterUnrelated = lookup(shelf, treeOf(one.root), false)?.seconds;
        one.commit({ 'core/b/b.ts': 'export const b = 2;\n' });

        // Then - the first reuses the pass, the second misses
        expect([afterUnrelated, lookup(shelf, treeOf(one.root), false)]).toStrictEqual([
            7,
            undefined,
        ]);
    });
});
