import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { filesOnDisk } from '../../__setup__/files.ts';
import { fieldOf, parsed } from '../__setup__/fields.ts';
import { factsOf } from '../__setup__/graph.ts';
import { load } from '../__setup__/tree.ts';
import type { Tree } from '../__setup__/tree.ts';

const root = join(import.meta.dir, '..', '..', '..');
const script = join(root, '.github', 'release', 'touched.sh');

type Sent = { readonly event?: string; readonly merged?: boolean };

// value: what the script answers of a merge whose branch changed the files named, each made of nothing.
function answer(files: readonly string[], { event = 'pull_request', merged = true }: Sent = {}) {
    const at = mkdtempSync(join(tmpdir(), 'touched-'));
    const env = { HOME: at, PATH: '/usr/bin:/bin' };
    const git = (...words: readonly string[]) =>
        Bun.spawnSync(['git', '-c', 'user.name=a', '-c', 'user.email=a@a.invalid', ...words], {
            cwd: at,
            env,
        });
    git('init', '-q', '-b', 'main');
    git('commit', '-q', '--allow-empty', '-m', 'one');
    git('switch', '-q', '-c', 'lot');
    for (const file of files) {
        mkdirSync(dirname(join(at, file)), { recursive: true });
        writeFileSync(join(at, file), file);
    }
    git('add', '.');
    git('commit', '-q', '--allow-empty', '-m', 'two');
    if (merged) {
        git('switch', '-q', 'main');
        git('merge', '-q', '--no-ff', '-m', 'three', 'lot');
    }
    const ran = Bun.spawnSync(['bash', script], {
        cwd: at,
        env: { ...env, GITHUB_EVENT_NAME: event },
    });
    rmSync(at, { force: true, recursive: true });
    return ran.stdout.toString().trim();
}

// value: the folders at the root of the tree, or of `packages/`, that hold a file the run on Ubuntu imports, near or far.
function readBy(tree: Tree, files: readonly string[]): readonly string[] {
    const seen = new Set<string>();
    const left = [...files];
    for (let file = left.pop(); file !== undefined; file = left.pop()) {
        if (!seen.has(file)) {
            seen.add(file);
            for (const { target } of factsOf(tree, file).edges) {
                if (target.kind === 'local') {
                    left.push(target.path);
                }
            }
        }
    }
    return [
        ...new Set(
            [...seen].map((file) =>
                file.split('/', file.startsWith('packages/') ? 2 : 1).join('/'),
            ),
        ),
    ];
}

describe('touched', () => {
    test('only checkout and the decision run when the Ubuntu proof is unnecessary', () => {
        // Given - the steps of the Systems job, including the cache before and after the proof
        const check = parsed(filesOnDisk(root).read('.github/workflows/check.yaml'));
        const job = fieldOf(check?.jobs, 'systems');
        const steps = fieldOf(job, 'steps');
        const all: readonly unknown[] = Array.isArray(steps) ? steps : [];
        const required = "steps.touched.outputs.systems != 'skip'";

        // Then - every step after the decision runs unless it explicitly said to skip
        expect(fieldOf(all[0], 'uses')).toMatch(/^actions\/checkout@/u);
        expect(fieldOf(all[1], 'id')).toBe('touched');
        expect(all.map((step) => fieldOf(step, 'if'))).toStrictEqual([
            undefined,
            undefined,
            required,
            required,
            required,
            required,
            `${required} && steps.ubuntu.outputs.cache-hit != 'true'`,
        ]);
    });

    test('the run on Ubuntu is left out only when every file changed is in a folder it never reads', () => {
        // Given - pull requests that change a face alone, then each kind of file the run may read beside it
        const beside = [
            'packages/test/case/own.ts',
            'packages/README.md',
            'store/machines/plugins/bat.yaml',
            'Makefile',
            '.github/workflows/check.yaml',
            'new/folder.txt',
        ].map((file) => answer(['apps/cli/a.ts', file]));

        // Then - the face alone leaves it out, and any other file runs it
        expect(answer(['apps/cli/a.ts', 'packages/core/engine/a.ts', 'docs/a.md'])).toBe(
            'systems=skip',
        );
        expect(beside).toStrictEqual(beside.map(() => 'systems=run'));
    });

    test('a push, a change of nothing, and a commit that is no merge run it', () => {
        // Given - each, on files that a pull request would leave it out for
        const file = ['apps/cli/a.ts'];

        // Then - nothing is left out by default
        expect([
            answer(file, { event: 'push' }),
            answer([]),
            answer(file, { merged: false }),
        ]).toStrictEqual(['systems=run', 'systems=run', 'systems=run']);
    });

    test('no folder that may leave it out holds a file the run imports, nor the store it reads', () => {
        // Given - the folders the script names, and those of every file the run reaches
        const files = filesOnDisk(root);
        const named = /^unread='(?<folders>[^']+)'$/mu.exec(
            files.read('.github/release/touched.sh') ?? '',
        );
        const unread = named?.groups?.folders?.split(' ') ?? [];
        const at = 'packages/test/specs/oracle/attest';
        const read = readBy(load(files), [
            `${at}/linux.guest.test.ts`,
            `${at}/__setup__/held.ts`,
            'packages/test/specs/__setup__/preload.ts',
        ]);

        const both = unread.filter((folder) => [...read, 'store', 'scripts'].includes(folder));

        // Then - the two share none
        expect(unread.length).toBeGreaterThan(0);
        expect(read).toStrictEqual(['packages/test']);
        expect(both).toStrictEqual([]);
    });
});
