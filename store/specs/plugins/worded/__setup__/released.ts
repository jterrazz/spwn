import { join } from 'node:path';

import { isWorded, sumsOf } from './sums.ts';

export const root = join(import.meta.dirname, '../../../../..');

// value: the store one commit holds: its ID, the version of its command line, and a line a file of the store that
// holds words, its sums before its path: a scan for credentials takes a sum after a name like `ssh-key` for one.
export type Released = {
    readonly commit: string;
    readonly files: readonly string[];
    readonly version: string;
};

export const recorded = 'store/specs/plugins/worded/shipped.json';

export function parsed(text: string): Readonly<Record<string, unknown>> {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null ? { ...value } : {};
}

function releasedOf(text: string): Released {
    const { commit, files, version } = parsed(text);
    return {
        commit: String(commit),
        files: Array.isArray(files) ? files.map(String) : [],
        version: String(version),
    };
}

function git(...words: readonly string[]): string {
    const ran = Bun.spawnSync(['git', ...words], { cwd: root });
    if (ran.exitCode !== 0) {
        throw new Error(`git ${words.join(' ')}: ${ran.stderr.toString()}`);
    }
    return ran.stdout.toString();
}

// value: the commit a person names, never one taken for them: with none, the call to write, and the exit that says so.
export function named(call: string): string | undefined {
    const commit = process.argv.at(2);
    if (commit === undefined || commit === '') {
        process.stderr.write(`Name the commit: pnpm --filter @spwn/store ${call} <commit>\n`);
        process.exitCode = 2;
        return undefined;
    }
    return commit;
}

export function released(name: string): Released {
    const commit = git('rev-parse', '--verify', '--end-of-options', `${name}^{commit}`).trim();
    const { version } = parsed(git('show', `${commit}:apps/cli/package.json`));
    const files = git('ls-tree', '-r', '--name-only', commit, '--', 'store')
        .split('\n')
        .filter((path) => isWorded(path) && !path.startsWith('store/specs/'))
        .map((path) => `${sumsOf(path, git('show', `${commit}:${path}`))} ${path}`);
    return { commit, files, version: String(version) };
}

// value: the sums a commit holds, whatever release they are of.
export function recordedAt(commit: string): Released {
    return releasedOf(git('show', `${commit}:${recorded}`));
}

// value: what one store holds otherwise than the sums say: its version, then each file, under one line that names it.
function otherwise(sums: Released, theirs: Released): readonly string[] {
    const ours = new Set(sums.files);
    const others = new Set(theirs.files);
    const lines = [
        ...sums.files.filter((line) => !others.has(line)),
        ...theirs.files.filter((line) => !ours.has(line)),
    ];
    const paths = [...new Set(lines.map((line) => line.split(' ')[2] ?? ''))].toSorted();
    const version = `the version: ${sums.version} recorded, ${theirs.version} there`;
    const apart = [...(sums.version === theirs.version ? [] : [version]), ...paths];
    return apart.length === 0
        ? []
        : [`Commit ${theirs.commit} is not as recorded:`, ...apart.map((one) => `  ${one}`)];
}

// invariant: the sums a commit holds are those of the commit they name, whose store and version it holds too.
export function refused(sums: Released, theirs: Released, tagged: Released): readonly string[] {
    return [...otherwise(sums, theirs), ...otherwise(sums, tagged)];
}
