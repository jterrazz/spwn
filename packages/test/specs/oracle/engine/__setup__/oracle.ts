import { existsSync } from 'node:fs';
import { join } from 'node:path';

import type { World } from '../../../../double/src/world.ts';

const tree = join(import.meta.dir, '..', '..', '..', '..', '..', '..');

// value: the Go oracle as it ships, built once by the Makefile's own target.

export const oracle = join(tree, '.artifacts', 'go', 'spwn');

export function built(): boolean {
    return (
        existsSync(oracle) ||
        Bun.spawnSync(['make', 'skeleton-build'], { cwd: tree }).exitCode === 0
    );
}

export interface Told {
    readonly exit: number;
    readonly stderr: string;
    readonly stdout: string;
}

// value: what the oracle's command line is handed in a world: the world's home and PATH alone, and what a proof adds.

function environment(on: World, adds: Readonly<Record<string, string>>): Record<string, string> {
    return { ...adds, HOME: on.home, PATH: on.path };
}

export function told(
    on: World,
    args: readonly string[],
    adds: Readonly<Record<string, string>> = {},
): Told {
    const done = Bun.spawnSync([oracle, ...args], { cwd: on.home, env: environment(on, adds) });
    return { exit: done.exitCode, stderr: done.stderr.toString(), stdout: done.stdout.toString() };
}

// invariant: an engine of the oracle opened in a world runs from its home with its stdin held, and answers once its
// status does; it ends when that stdin closes, and `ended` answers its exit.

export async function opened(
    on: World,
    adds: Readonly<Record<string, string>> = {},
): Promise<{ readonly answered: boolean; readonly ended: () => Promise<number> }> {
    const engine = Bun.spawn([oracle, 'internal', 'engine'], {
        cwd: on.home,
        env: environment(on, adds),
        stderr: 'ignore',
        stdin: 'pipe',
        stdout: 'ignore',
    });
    let answered = false;
    for (let tries = 0; tries < 100 && !answered; tries += 1) {
        answered = told(on, ['status'], adds).exit === 0;
        await Bun.sleep(answered ? 0 : 100);
    }
    return {
        answered,
        ended: async () => {
            await engine.stdin.end();
            return await engine.exited;
        },
    };
}
