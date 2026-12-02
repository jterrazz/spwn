import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { runJob } from '../__setup__/job.ts';
import { repository } from '../__setup__/repository.ts';
import type { Repository } from '../__setup__/repository.ts';
import { lookup, record } from '../__setup__/store.ts';
import type { Shelf } from '../__setup__/store.ts';
import type { Suite } from '../__setup__/suites.ts';
import { treeOf } from '../__setup__/tree.ts';

// value: a suite whose shell reads the source through a child process of its own, a `cat` it forks and waits for.
const suite: Suite = {
    class: 'linux-any',
    command: ['sh', '-c', 'cat core/a.ts > /dev/null; true'],
    flaky: false,
    heavy: false,
    id: 'child',
    seconds: 1,
};

const made: string[] = [];

afterEach(() => {
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

const traced = process.platform === 'linux' && Bun.which('strace') !== null;

interface Kept {
    readonly repo: Repository;
    readonly shelf: Shelf;
    readonly reads: string[];
}

// value: a pass of the suite kept on a repository of two files, with the paths its run read as entries.
async function keptPass(): Promise<Kept> {
    const repo = repository({ 'core/a.ts': 'export const a = 1;\n', 'docs/x.md': 'words\n' });
    const store = mkdtempSync(join(tmpdir(), 'runner-child-'));
    made.push(repo.root, store);
    const result = await runJob(repo.root, suite, join(store, 'out'), true);
    const shelf = { fixed: result.fixed, store, suite: suite.id };
    record(shelf, treeOf(repo.root), {
        inputs: result.inputs,
        passed: result.exit === 0,
        seconds: 1,
    });
    const reads = result.inputs.filter((one) => one.kind === 'entry').map((one) => one.path);
    return { reads, repo, shelf };
}

describe('child', () => {
    test('keys the file a child process read', async () => {
        if (!traced) {
            return;
        }

        // Given - a pass of a suite whose forked `cat` read core/a.ts
        const kept = await keptPass();

        // Then - the file is an input, and the same tree is reused
        expect(kept.reads).toContain('core/a.ts');
        expect(lookup(kept.shelf, treeOf(kept.repo.root), false)?.seconds).toBe(1);
    });

    test('reruns the suite when the file its child process read changes', async () => {
        if (!traced) {
            return;
        }

        // Given - a pass of a suite whose forked `cat` read core/a.ts
        const kept = await keptPass();

        // When - that file changes
        kept.repo.commit({ 'core/a.ts': 'export const a = 2;\n' });

        // Then - it reruns
        expect(lookup(kept.shelf, treeOf(kept.repo.root), false)).toBeUndefined();
    });

    test('reuses the suite when a file nobody read changes', async () => {
        if (!traced) {
            return;
        }

        // Given - a pass of a suite whose forked `cat` read core/a.ts
        const kept = await keptPass();

        // When - another file changes
        kept.repo.commit({ 'docs/x.md': 'other words\n' });

        // Then - it is reused, with the seconds it saves
        expect(lookup(kept.shelf, treeOf(kept.repo.root), false)?.seconds).toBe(1);
    });
});
