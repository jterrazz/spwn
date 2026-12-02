import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

// value: a throwaway git repository under the system's temporary folder, committed with a fixed author and moment, so
// a test can change one file, commit, and read the tree git holds.
export interface Repository {
    readonly commit: (files: Readonly<Record<string, string>>) => void;
    readonly remove: () => void;
    readonly root: string;
}

function git(root: string, args: readonly string[]): void {
    const run = Bun.spawnSync(
        [
            'git',
            '-c',
            'user.name=runner',
            '-c',
            'user.email=runner@example.invalid',
            '-c',
            'commit.gpgsign=false',
            ...args,
        ],
        {
            cwd: root,
            env: {
                GIT_AUTHOR_DATE: '2026-12-02T00:00:00Z',
                GIT_COMMITTER_DATE: '2026-12-02T00:00:00Z',
                PATH: '/usr/bin:/bin:/usr/local/bin:/opt/homebrew/bin',
            },
        },
    );
    if (run.exitCode !== 0) {
        throw new Error(`git ${args.join(' ')}: ${run.stderr.toString()}`);
    }
}

export function repository(files: Readonly<Record<string, string>>): Repository {
    const root = mkdtempSync(join(tmpdir(), 'runner-'));
    git(root, ['init', '-q', '-b', 'main']);
    const commit = (changed: Readonly<Record<string, string>>): void => {
        for (const [path, text] of Object.entries(changed)) {
            mkdirSync(dirname(join(root, path)), { recursive: true });
            writeFileSync(join(root, path), text);
        }
        git(root, ['add', '-A']);
        git(root, ['commit', '-q', '--allow-empty', '-m', 'change']);
    };
    commit(files);
    const remove = (): void => {
        rmSync(root, { force: true, recursive: true });
    };
    return { commit, remove, root };
}
