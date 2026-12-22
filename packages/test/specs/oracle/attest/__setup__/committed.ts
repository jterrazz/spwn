import { join, resolve } from 'node:path';

export const root = resolve(import.meta.dir, '..', '..', '..', '..', '..', '..');

// value: what git answers of the checkout this file is in, whatever repository the caller's own variables name.
export function git(words: readonly string[], at = root): string {
    const kept = Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'));
    const run = Bun.spawnSync(['git', ...words], { cwd: at, env: Object.fromEntries(kept) });
    if (run.exitCode !== 0) {
        throw new Error(`git ${words.join(' ')}: ${run.stderr.toString()}`);
    }
    return run.stdout.toString().trim();
}

// invariant: a commit holds the package when git sees no change in it, and no file it ignores beside the cases: such a
// file would be laid in a home, and no commit would say so.
export function committed(at = root): boolean {
    const changed = git(['status', '--porcelain', '--', 'packages/test'], at);
    const systems = join('packages', 'test', 'systems');
    const ignored = git(['status', '--porcelain', '--ignored', '--', systems], at);
    return changed === '' && ignored === '';
}
