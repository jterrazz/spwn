import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { createSystem, git, realKernel } from '../../../../composition.ts';
import type { Git, Locks } from '../../../../contract/git.ts';
import type { Runner } from '../../../../contract/local.ts';
import { ending } from '../../../../internal/infrastructure/local/__tests__/__setup__/ending.ts';
import type { Places } from '../../../__setup__/installed.ts';
import { context } from '../../../__setup__/plan.ts';

// value: the folders a proof finds git in, never the PATH of the process that runs it.
export const found = '/usr/local/bin:/usr/bin:/bin';

// value: git run plainly in a folder, as a person would, to lay a repository for the proof.
export async function plainly(
    programs: Runner,
    folder: string,
    home: string,
    ...args: readonly string[]
): Promise<string> {
    const ran = await programs.run(context, {
        args: ['-C', folder, ...args],
        env: [
            `PATH=${found}`,
            `HOME=${home}`,
            'GIT_CONFIG_NOSYSTEM=1',
            'GIT_AUTHOR_NAME=a',
            'GIT_AUTHOR_EMAIL=a@a',
            'GIT_COMMITTER_NAME=a',
            'GIT_COMMITTER_EMAIL=a@a',
        ],
        program: 'git',
    });
    if (ran.exit !== 0) {
        throw new Error(`git ${args.join(' ')}: ${ran.output} ${ran.errors}`);
    }
    return ran.output.trim();
}

// value: files no proof reaches: a proof that never lays a copy hands them, and any reach is its failure.
export const unreached: Locks = {
    read: async () => await Promise.reject(new Error('no file is reached')),
    remove: async () => {
        await Promise.reject(new Error('no file is reached'));
    },
};

// value: the real files below a folder, opened for a state of the proof's own in its home.
export async function filesBelow(home: string, folder: string): Promise<Locks> {
    const told = await createSystem(realKernel(ending)).opened(join(home, 'state'), home);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    return await told.local.files(folder);
}

// value: git's typed program over the real files below the folder of the copies.
export async function overFiles(programs: Runner, home: string, ceiling: string): Promise<Git> {
    return git(programs, found, home, { at: ceiling, locks: await filesBelow(home, ceiling) });
}

export const first = { 'plugins/lint.yaml': 'kind: plugin\nsummary: Lint.\n' };
export const second = {
    'plugins/lint.yaml': 'kind: plugin\nsummary: Lint, again.\n',
    'plugins/new.yaml': 'kind: plugin\nsummary: New.\n',
};

export function laid(copy: string, files: Readonly<Record<string, string>>): void {
    for (const [name, text] of Object.entries(files)) {
        writeFileSync(join(copy, name), text, { mode: 0o644 });
    }
}

// value: a copy of the proof's own under a folder of copies, a repository of two commits, the first holding a plugin
// and a list of files git ignores, the second changing the plugin and adding one; the copy left at the first.
export async function twice(
    programs: Runner,
    home: string,
    places: Places,
): Promise<{
    readonly ceiling: string;
    readonly commits: readonly [string, string];
    readonly copy: string;
}> {
    const ceiling = places.place();
    const copy = join(ceiling, 'acme');
    mkdirSync(join(copy, 'plugins'), { recursive: true });
    await plainly(programs, copy, home, 'init', '--quiet');
    laid(copy, { ...first, '.gitignore': '*.log\n' });
    await plainly(programs, copy, home, 'add', '--all');
    await plainly(programs, copy, home, 'commit', '--quiet', '--no-verify', '-m', 'one');
    const one = await plainly(programs, copy, home, 'rev-parse', 'HEAD');
    laid(copy, second);
    await plainly(programs, copy, home, 'add', '--all');
    await plainly(programs, copy, home, 'commit', '--quiet', '--no-verify', '-m', 'two');
    const two = await plainly(programs, copy, home, 'rev-parse', 'HEAD');
    await plainly(programs, copy, home, 'checkout', '--quiet', '--detach', one);
    return { ceiling, commits: [one, two], copy };
}
