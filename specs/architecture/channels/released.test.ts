import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { channels } from '../../../core/kernel/program/channels.ts';
import { filesOnDisk } from '../../__setup__/files.ts';
import { leafOf } from '../__setup__/rules/configured.ts';

const root = join(import.meta.dir, '..', '..', '..');

function checkedPackages(): void {
    const files = filesOnDisk(root);
    const workflow = files.read('.github/workflows/check.yaml') ?? '';
    const prepare = /- run: bash \.github\/release\/packages\.sh\s+- run:\s*$/u;
    const installs = workflow.split('pnpm install --frozen-lockfile').slice(0, -1);
    expect(installs.map((step) => prepare.test(step))).toStrictEqual([
        true,
        true,
        true,
        true,
        true,
        true,
        true,
    ]);
    const script = files.read('.github/release/packages.sh');
    expect(script).toContain('shasum -a 256 -c');
    expect(script).toContain('cdbad6565913cc67d13169ff480fefb863584c76');
    expect(script).toContain('4382d2f3936d9ad3d35d79bff7015fe99736370e');
}

describe('released', () => {
    test(
        'each check builds the pinned development packages before the frozen install',
        checkedPackages,
    );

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
        expect(key).toContain("hashFiles('app/desktop/native/Cargo.lock'");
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
        writeFileSync(owing, 'core/x/x.ts SPACES-9\n');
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
            return [ran.exitCode, stderr.includes('refused: ') ? 'refused' : stderr];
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
