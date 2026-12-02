import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Input } from '../__setup__/observe.ts';
import { observe } from '../__setup__/observe.ts';
import { repository } from '../__setup__/repository.ts';
import type { Repository } from '../__setup__/repository.ts';
import { lookup, record } from '../__setup__/store.ts';
import { keyed, treeOf } from '../__setup__/tree.ts';

// value: what a suite read: the source it tests, the names of its folder, and a file it looked for and did not find.
const read: readonly Input[] = [
    { kind: 'entry', path: 'core/a.ts' },
    { kind: 'names', path: 'core' },
    { kind: 'entry', path: 'core/absent.ts' },
];

const files = {
    'core/a.ts': 'export const a = 1;\n',
    'core/b.ts': 'export const b = 2;\n',
    'docs/unrelated.md': 'words\n',
};

const made: string[] = [];

afterEach(() => {
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

interface Kept {
    readonly hit: (flaky?: boolean) => boolean;
    readonly ran: (inputs: readonly Input[], passed?: boolean) => void;
    readonly repo: Repository;
    readonly saved: () => number | undefined;
}

// value: a repository of three files and an empty store, with the suite's runs recorded and looked up on its tree.
function keptRuns(): Kept {
    const repo = repository(files);
    const store = mkdtempSync(join(tmpdir(), 'runner-store-'));
    made.push(repo.root, store);
    const shelf = { fixed: 'fixed', store, suite: 'suite' };
    return {
        hit: (flaky = false) => lookup(shelf, treeOf(repo.root), flaky) !== undefined,
        ran: (inputs, passed = true) => {
            record(shelf, treeOf(repo.root), { inputs, passed, seconds: 12 });
        },
        repo,
        saved: () => lookup(shelf, treeOf(repo.root), false)?.seconds,
    };
}

describe('store', () => {
    test('reuses a pass on the tree it ran', () => {
        // Given - a pass recorded
        const kept = keptRuns();
        kept.ran(read);

        // Then - the same tree hits, with the seconds it saves
        expect(kept.saved()).toBe(12);
    });

    test('reruns a suite when one byte of a file it read changes', () => {
        // Given - a pass recorded
        const kept = keptRuns();
        kept.ran(read);

        // When - one byte of the source it read changes
        kept.repo.commit({ 'core/a.ts': 'export const a = 2;\n' });

        // Then - it misses
        expect(kept.hit()).toBe(false);
    });

    test('reuses a pass when a file it never read changes', () => {
        // Given - a pass recorded
        const kept = keptRuns();
        kept.ran(read);

        // When - a file of another folder changes, and a file it never read changes in its own folder
        kept.repo.commit({
            'core/b.ts': 'export const b = 3;\n',
            'docs/unrelated.md': 'other words\n',
        });

        // Then - it hits
        expect(kept.hit()).toBe(true);
    });

    test('reruns a suite when a file it looked for and did not find appears', () => {
        // Given - a pass recorded
        const kept = keptRuns();
        kept.ran(read);

        // When - the file it found absent is added
        kept.repo.commit({ 'core/absent.ts': 'export {};\n' });

        // Then - it misses, the folder's names and the absence both changed
        expect(kept.hit()).toBe(false);
    });

    test('never reuses a failure', () => {
        // Given - a failure recorded
        const kept = keptRuns();
        kept.ran(read, false);

        // Then - the same tree misses
        expect(kept.hit()).toBe(false);
    });

    test('reuses a flaky suite only after two passes', () => {
        // Given - one pass of a suite declared flaky
        const kept = keptRuns();
        kept.ran(read);
        const afterOne = kept.hit(true);

        // When - a second pass on the same inputs
        kept.ran(read);

        // Then - one pass was not enough, two are
        expect([afterOne, kept.hit(true)]).toStrictEqual([false, true]);
    });

    test('marks a suite flaky when a pass and a failure share their inputs', () => {
        // Given - a pass, then a failure on the same tree
        const kept = keptRuns();
        kept.ran(read);
        kept.ran(read, false);

        // When - two more passes
        kept.ran(read);
        kept.ran(read);

        // Then - the inputs that once failed are never reused
        expect(kept.hit()).toBe(false);
    });

    test('never reuses a pass a later failure on its tree contradicts, whatever that failure read', () => {
        // Given - a pass on what it read, and a failure on the same tree that read another file
        const kept = keptRuns();
        kept.ran(read);
        kept.ran([{ kind: 'entry', path: 'core/b.ts' }], false);

        // Then - the pass is not reused on that tree
        expect(kept.hit()).toBe(false);
    });

    test('refuses to key a run that read a file git does not hold', () => {
        // Given - a run that read a file of the clone that is no file of git
        const kept = keptRuns();
        const stray = {
            act: 'read' as const,
            argv: [],
            found: true,
            path: '/r/core/stray.ts',
            pid: 1,
        };
        const observed = observe([stray], '/r', (path) => path);

        // Then - it is unkeyable, the file named
        expect(keyed(observed, treeOf(kept.repo.root), []).unkeyable).toStrictEqual([
            'read core/stray.ts, which is no file of git at the commit and which the run did not write',
        ]);
    });
});
