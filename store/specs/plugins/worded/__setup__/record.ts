import { join } from 'node:path';

import { isWorded, sumsOf } from './sums.ts';

const root = join(import.meta.dirname, '../../../../..');

function git(...words: readonly string[]): string {
    const ran = Bun.spawnSync(['git', ...words], { cwd: root });
    if (ran.exitCode !== 0) {
        throw new Error(`git ${words.join(' ')}: ${ran.stderr.toString()}`);
    }
    return ran.stdout.toString();
}

// value: the release to record: its commit, and the version its command line says.
const commit = git('rev-parse', `${process.argv[2] ?? 'HEAD'}^{commit}`).trim();
const said: unknown = JSON.parse(git('show', `${commit}:app/cli/package.json`));
const version = typeof said === 'object' && said !== null && 'version' in said ? said.version : '';

const paths = git('ls-tree', '-r', '--name-only', commit, '--', 'store')
    .split('\n')
    .filter((path) => isWorded(path) && !path.startsWith('store/specs/'));
// value: a line a file, its sums before its path: a scan for credentials takes a sum after a name like `ssh-key` for one.
const files = paths.map((path) => `${sumsOf(path, git('show', `${commit}:${path}`))} ${path}`);
await Bun.write(
    join(import.meta.dirname, '../shipped.json'),
    `${JSON.stringify({ commit, files, version }, undefined, 4)}\n`,
);
