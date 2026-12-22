import { resolve } from 'node:path';

import { packageData } from '../../../../case/own.ts';

export const root = resolve(import.meta.dir, '..', '..', '..', '..', '..', '..');

// value: what git answers of the checkout this file is in, whatever repository the caller's own variables name.
export function git(words: readonly string[], at = root, env = process.env): string {
    const kept = Object.entries(env).filter(([name]) => !name.startsWith('GIT_'));
    const run = Bun.spawnSync(['git', ...words], { cwd: at, env: Object.fromEntries(kept) });
    if (run.exitCode !== 0) {
        throw new Error(`git ${words.join(' ')}: ${run.stderr.toString()}`);
    }
    return run.stdout.toString().trim();
}

// invariant: a commit holds the package when git sees no change in it, and no file it ignores beside the cases: such a
// file would be laid in a home, and no commit would say so.
export function committed(at = root, env = process.env): boolean {
    const changed = git(['status', '--porcelain', '--', 'packages/test'], at, env);
    const { path } = packageData();
    const ignored = git(['status', '--porcelain', '--ignored', '--', path], at, env);
    return changed === '' && ignored === '';
}
