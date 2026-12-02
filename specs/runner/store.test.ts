import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { fixedKey, toolchain } from './__setup__/facts.ts';
import type { Input } from './__setup__/observe.ts';
import { observe } from './__setup__/observe.ts';
import { repository } from './__setup__/repository.ts';
import type { Repository } from './__setup__/repository.ts';
import { lookup, record } from './__setup__/store.ts';
import { keyed, treeOf } from './__setup__/tree.ts';

// value: what a suite read: the source it tests, the names of its folder, and a file it looked for and did not find.
const read: readonly Input[] = [
    { kind: 'entry', path: 'core/a.ts' },
    { kind: 'names', path: 'core' },
    { kind: 'entry', path: 'core/absent.ts' },
];

const files = { 'core/a.ts': 'export const a = 1;\n', 'core/b.ts': 'export const b = 2;\n', 'docs/unrelated.md': 'words\n' };

let repo: Repository;
let store: string;

beforeEach(() => {
    repo = repository(files);
    store = mkdtempSync(join(tmpdir(), 'runner-store-'));
});

afterEach(() => {
    repo.remove();
    rmSync(store, { force: true, recursive: true });
});

function passOn(inputs: readonly Input[], passed = true): void {
    record(store, 'suite', 'fixed', treeOf(repo.root), { inputs, passed, seconds: 12 });
}

const hitNow = (flaky = false): boolean => lookup(store, 'suite', 'fixed', treeOf(repo.root), flaky) !== undefined;

describe('store', () => {
    test('reuses a pass on the tree it ran', () => {
        // Given - a pass recorded
        passOn(read);

        // Then - the same tree hits, with the seconds it saves
        expect(lookup(store, 'suite', 'fixed', treeOf(repo.root), false)?.seconds).toBe(12);
    });

    test('reruns a suite when one byte of a file it read changes', () => {
        // Given - a pass recorded
        passOn(read);

        // When - one byte of the source it read changes
        repo.commit({ 'core/a.ts': 'export const a = 2;\n' });

        // Then - it misses
        expect(hitNow()).toBe(false);
    });

    test('reuses a pass when a file it never read changes', () => {
        // Given - a pass recorded
        passOn(read);

        // When - a file of another folder changes, and a file it never read changes in its own folder
        repo.commit({ 'core/b.ts': 'export const b = 3;\n', 'docs/unrelated.md': 'other words\n' });

        // Then - it hits
        expect(hitNow()).toBe(true);
    });

    test('reruns a suite when a file it looked for and did not find appears', () => {
        // Given - a pass recorded
        passOn(read);

        // When - the file it found absent is added
        repo.commit({ 'core/absent.ts': 'export {};\n' });

        // Then - it misses, the folder's names and the absence both changed
        expect(hitNow()).toBe(false);
    });

    test('never reuses a failure', () => {
        // Given - a failure recorded
        passOn(read, false);

        // Then - the same tree misses
        expect(hitNow()).toBe(false);
    });

    test('reuses a flaky suite only after two passes', () => {
        // Given - one pass of a suite declared flaky
        passOn(read);
        const afterOne = hitNow(true);

        // When - a second pass on the same inputs
        passOn(read);

        // Then - one pass was not enough, two are
        expect([afterOne, hitNow(true)]).toStrictEqual([false, true]);
    });

    test('marks a suite flaky when a pass and a failure share their inputs', () => {
        // Given - a pass, then a failure on the same tree
        passOn(read);
        passOn(read, false);

        // When - two more passes
        passOn(read);
        passOn(read);

        // Then - the inputs that once failed are never reused
        expect(hitNow()).toBe(false);
    });

    test('never reuses a pass a later failure on its tree contradicts, whatever that failure read', () => {
        // Given - a pass on what it read, and a failure on the same tree that read another file
        passOn(read);
        passOn([{ kind: 'entry', path: 'core/b.ts' }], false);

        // Then - the pass is not reused on that tree
        expect(hitNow()).toBe(false);
    });

    test('refuses to key a run that read a file git does not hold', () => {
        // Given - a run that read a file of the clone that is no file of git
        const tree = treeOf(repo.root);
        const observed = observe([{ act: 'read', argv: [], found: true, path: '/r/core/stray.ts' }], '/r', (path) => path);

        // Then - it is unkeyable, the file named
        expect(keyed(observed, tree, []).unkeyable).toStrictEqual([
            'read core/stray.ts, which is no file of git at the commit and which the run did not write',
        ]);
    });
});

describe('fixed key', () => {
    function keyOf(): string {
        return fixedKey(toolchain(repo.root, treeOf(repo.root)), 'suite', ['make', 'test']);
    }

    test('moves with the pinned Bun, a toolchain package, the oracle and the epoch, and with nothing a suite reads', () => {
        // Given - a clone with a toolchain package and an oracle
        mkdirSync(join(repo.root, '.artifacts/packages'), { recursive: true });
        writeFileSync(join(repo.root, '.artifacts/packages/jterrazz-test-19.2.0.tgz'), 'one');
        repo.commit({ '.bun-version': '1.4.5\n', '__legacy__/go/go.mod': 'module spwn.sh\n', 'specs/runner/epoch': '1\n' });
        const keys = [keyOf()];

        // When - a file of the tree outside them changes, then each of them in turn
        repo.commit({ 'core/a.ts': 'export const a = 9;\n' });
        keys.push(keyOf());
        repo.commit({ '.bun-version': '1.4.6\n' });
        keys.push(keyOf());
        writeFileSync(join(repo.root, '.artifacts/packages/jterrazz-test-19.2.0.tgz'), 'two');
        keys.push(keyOf());
        repo.commit({ '__legacy__/go/go.mod': 'module spwn.sh\n\ngo 1.27\n' });
        keys.push(keyOf());
        repo.commit({ 'specs/runner/epoch': '2\n' });
        keys.push(keyOf());

        // Then - the tree's change leaves the key, and each of the four moves it
        expect(keys[1]).toBe(keys[0]);
        expect(new Set(keys.slice(1)).size).toBe(5);
    });
});
