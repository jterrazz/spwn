import type { Step } from '@spwn/core/plugin';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    statSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// value: a home of the proof's own, whose steps run on this computer's shell and git: the emulated systems run no
// shell, and the identity is read on the input of one.
export type RealHome = {
    readonly files: () => Readonly<Record<string, string>>;
    readonly git: (key: string) => string;
    readonly run: (steps: readonly Step[]) => readonly number[];
};

const homes: string[] = [];

export function homeOf(laid: Readonly<Record<string, string>> = {}): RealHome {
    const place = join(tmpdir(), 'spwn-identity-');
    const home = realpathSync(mkdtempSync(place));
    homes.push(home);
    for (const [path, text] of Object.entries(laid)) {
        mkdirSync(join(home, path, '..'), { recursive: true });
        writeFileSync(join(home, path), text);
    }
    const spawned = (words: readonly string[], stdin: 'ignore' | Uint8Array = 'ignore') =>
        Bun.spawnSync([...words], {
            cwd: home,
            env: { GIT_CONFIG_NOSYSTEM: '1', HOME: home, PATH: '/usr/bin:/bin' },
            stderr: 'pipe',
            stdin,
            stdout: 'pipe',
        });
    return {
        files: () => filesOf(home),
        git: (key) => {
            const repository = join(home, 'repository');
            if (!existsSync(repository)) {
                spawned(['git', 'init', '-q', repository]);
            }
            const read = spawned(['git', '-C', repository, 'config', '--get', key]);
            return read.stdout.toString().replace(/\n$/u, '');
        },
        run: (steps) =>
            steps.map(
                (step) => spawned(step.run(), step.input()?.reveal() ?? 'ignore').exitCode ?? -1,
            ),
    };
}

// value: every file of the home that holds something, by its path, the repository of the reads left out: git leaves an
// empty global file once its last key is gone, which it reads as none.
function filesOf(home: string): Readonly<Record<string, string>> {
    return Object.fromEntries(
        readdirSync(home, { encoding: 'utf8', recursive: true })
            .filter((path) => !path.startsWith('repository') && statSync(join(home, path)).isFile())
            .map((path) => [path, readFileSync(join(home, path), 'utf8')] as const)
            .filter(([, text]) => text !== '')
            .toSorted(([one], [other]) => one.localeCompare(other)),
    );
}

export function forgetHomes(): void {
    for (const home of homes.splice(0)) {
        rmSync(home, { force: true, recursive: true });
    }
}
