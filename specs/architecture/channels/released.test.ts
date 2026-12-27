import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { channels } from '../../../packages/core/kernel/program/channels.ts';
import { filesOnDisk } from '../../__setup__/files.ts';
import { leafOf } from '../__setup__/rules/configured.ts';

const root = join(import.meta.dir, '..', '..', '..');

// value: the packages the tree is checked with, which come from the registry like any other.
const checkers = ['@jterrazz/documentation', '@jterrazz/test', '@jterrazz/typescript'];

describe('released', () => {
    test('the packages the tree is checked with come from the registry, at the sums the lockfile holds', () => {
        // Given - what the workspace asks for, what the lockfile resolved, and what each workflow and the Makefile install with
        const files = filesOnDisk(root);
        const manifest = files.read('package.json') ?? '';
        const lock = files.read('pnpm-lock.yaml') ?? '';
        const workflows = readdirSync(join(root, '.github/workflows')).map(
            (name) => files.read(`.github/workflows/${name}`) ?? '',
        );

        // Then - each is asked by a range and locked to a sum, and nothing installs past the lockfile
        const asked = checkers.map((name) => new RegExp(`"${name}": "\\^\\d`, 'u').test(manifest));
        const summed = checkers.map((name) =>
            new RegExp(`^ {2}'${name}@[\\d.]+':\\n +resolution: \\{integrity: sha512-`, 'mu').test(
                lock,
            ),
        );
        const installs = [files.read('Makefile') ?? '', ...workflows].flatMap(
            (text) => text.match(/pnpm install.*/gu) ?? [],
        );
        expect([asked, summed]).toStrictEqual([
            [true, true, true],
            [true, true, true],
        ]);
        expect(new Set(installs)).toStrictEqual(new Set(['pnpm install --frozen-lockfile']));
        expect(files.read('Makefile')).toMatch(/^install:.*\n\tpnpm install --frozen-lockfile$/mu);
    });

    test('the crates kept for the native proofs are of the webview they were compiled against', () => {
        // Given - the steps of the native job up to the ones it reads its crates from
        const workflow = filesOnDisk(root).read('.github/workflows/check.yaml') ?? '';
        const [, job = ''] = workflow.split('\n    native:\n');
        const [before = '', after = ''] = job.split('id: cargo\n');
        const [, key = ''] = /^ +key: (?<key>.*)$/mu.exec(after) ?? [];

        // Then - the version installed is read once it is there, and is a part of the key
        expect(before).toMatch(
            /install .*libwebkit2gtk-4\.1-dev\n[^]*dpkg-query [^\n]*libwebkit2gtk-4\.1-dev\)" >> "\$GITHUB_OUTPUT"\n +id: webkit\n/u,
        );
        expect(key).toMatch(/\$\{\{ steps\.webkit\.outputs\.version \}\}/u);
        expect(key).toContain("hashFiles('apps/desktop/native/Cargo.lock'");
    });

    test("the leaf the rules judge the sources under is next's, a folder name that is not the program's", () => {
        // Given - the table, and a table whose next has no folder name, or the program's
        const said = [
            leafOf(channels, 'spwn'),
            leafOf({ next: { leaf: 'Spwn Next' } }, 'spwn'),
            leafOf({ next: { leaf: 'spwn' } }, 'spwn'),
        ];

        // Then - the table's is sound, and each other is refused
        expect(said.map((one) => one.length)).toStrictEqual([0, 1, 1]);
        expect(filesOnDisk(root).read('product.yaml')).not.toMatch(/^leaf:/mu);
    });

    test('a release is built only once no file is owed, and a word of the environment is never the channel', () => {
        // Given - a list that owes one file, an empty one, and the check of the word run as make runs it
        const folder = mkdtempSync(join(tmpdir(), 'channels-'));
        const [owing, empty] = [join(folder, 'owing.txt'), join(folder, 'empty.txt')];
        writeFileSync(owing, 'packages/core/x/x.ts SPACES-9\n');
        writeFileSync(empty, '');
        const run = (
            words: readonly string[],
            env: Readonly<Record<string, string>> = {},
        ): readonly [number, string] => {
            const ran = Bun.spawnSync(
                ['make', '--no-print-directory', '-s', 'channeled', ...words],
                { cwd: root, env: { HOME: folder, PATH: '/usr/bin:/bin', ...env } },
            );
            const stderr = ran.stderr.toString();
            return [ran.exitCode ?? -1, stderr.includes('refused: ') ? 'refused' : stderr];
        };

        // When - each channel is checked against each list, and a channel is exported instead of named
        const said = {
            exported: run([], { CHANNEL: 'release' }),
            nextOwing: run(['CHANNEL=next', `OWED=${owing}`]),
            releaseEmpty: run(['CHANNEL=release', `OWED=${empty}`]),
            releaseOwing: run(['CHANNEL=release', `OWED=${owing}`]),
            releaseTree: run(['CHANNEL=release']),
        };
        rmSync(folder, { force: true, recursive: true });

        // Then - only the release with a file owed, and the exported word, are refused
        expect(said).toStrictEqual({
            exported: [2, 'refused'],
            nextOwing: [0, ''],
            releaseEmpty: [0, ''],
            releaseOwing: [2, 'refused'],
            releaseTree: [0, ''],
        });
    });
});
