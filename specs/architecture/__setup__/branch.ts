import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');

// value: a file as the base branch keeps it, or nothing while the base has none yet; a base branch the clone lacks is
// a failure of the proof, never a skip.
export function onBase(path: string): string | undefined {
    const base = Bun.spawnSync(
        ['git', 'rev-parse', '--verify', '--quiet', 'origin/rework/skeleton^{commit}'],
        { cwd: root },
    );
    if (base.exitCode !== 0) {
        throw new Error(
            'origin/rework/skeleton is not in this clone: fetch it before the proof runs',
        );
    }
    const shown = Bun.spawnSync(['git', 'show', `origin/rework/skeleton:${path}`], { cwd: root });
    return shown.exitCode === 0 ? shown.stdout.toString() : undefined;
}
