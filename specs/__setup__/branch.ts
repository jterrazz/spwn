import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../..');

function git(at: string, argv: readonly string[]): string | undefined {
    const ran = Bun.spawnSync(['git', ...argv], { cwd: at });
    return ran.exitCode === 0 ? ran.stdout.toString() : undefined;
}

// invariant: a tree is compared with main as it last took it, the merge base of the two, so a limit main lowered since
// is judged once main is merged, and never red before; a clone with no main, or one cut too short to know where it left
// main, is a failure of the proof, never a skip.
// value: a file as main keeps it, or nothing while main has none yet.
export function onBase(path: string, at: string = root): string | undefined {
    const base = git(at, ['merge-base', 'HEAD', 'origin/main'])?.trim();
    if (base === undefined) {
        throw new Error(
            'this clone does not know where it left origin/main: fetch main with its history before the proof runs',
        );
    }
    return git(at, ['show', `${base}:${path}`]);
}
