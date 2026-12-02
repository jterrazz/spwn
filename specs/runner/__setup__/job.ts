import { closeSync, mkdirSync, openSync } from 'node:fs';
import { hostname } from 'node:os';
import { join } from 'node:path';

import { fixedKey, toolchain } from './facts.ts';
import { graphOf, inputsFor } from './inputs.ts';
import type { Suite } from './suites.ts';
import { digestOf, treeOf } from './tree.ts';
import type { Input } from './tree.ts';

// value: what one suite's run left: its exit, how long it took, and, when the run can be kept, the fixed key and the
// inputs the suite is declared to depend on, which the store records; `unkeyable` says why a run is never reused.
export interface Result {
    readonly commit: string;
    readonly digest: string | undefined;
    readonly exit: number;
    readonly fixed: string;
    readonly host: string;
    readonly inputs: readonly Input[];
    readonly seconds: number;
    readonly suite: string;
    readonly unkeyable: readonly string[];
}

// value: what the clean between two jobs keeps of a clone: what pnpm installed, the toolchain's packages and cargo's
// build of the door, each held by the fixed key or the lockfile; every other file git does not hold is removed.
export const kept = ['node_modules', '/.artifacts/packages', '/.artifacts/door/target'];

function git(root: string, args: readonly string[]): string {
    return Bun.spawnSync(['git', ...args], {
        cwd: root,
        stderr: 'pipe',
        stdout: 'pipe',
    }).stdout.toString();
}

export function clean(root: string): void {
    git(root, ['reset', '-q', '--hard']);
    git(root, ['clean', '-fdxq', ...kept.flatMap((one) => ['-e', one])]);
}

// invariant: a run is kept only when it began in a clone equal to its commit with the cache on; the key is declared
// (`inputs.ts`), never measured, so a suite that reads what it did not declare is a defect of its declaration.
export async function runJob(
    root: string,
    suite: Suite,
    out: string,
    cache: boolean,
): Promise<Result> {
    mkdirSync(out, { recursive: true });
    const cleanAtStart = git(root, ['status', '--porcelain']).trim() === '';
    const tree = treeOf(root);
    const fixed = fixedKey(toolchain(root, tree), suite.id, suite.command);
    const inputs = inputsFor(suite.scope, graphOf(root, tree), tree);
    const log = openSync(join(out, `${suite.id.replaceAll('/', '_')}.log`), 'w');
    const began = performance.now();
    const child = Bun.spawn([...suite.command], {
        cwd: root,
        stderr: log,
        stdin: 'ignore',
        stdout: log,
    });
    const exit = await child.exited;
    const seconds = Math.round((performance.now() - began) / 100) / 10;
    closeSync(log);
    const unkeyable: string[] = [];
    if (!cache) {
        unkeyable.push('the cache is off');
    }
    if (!cleanAtStart) {
        unkeyable.push('the clone differed from its commit when the run began');
    }
    return {
        commit: git(root, ['rev-parse', 'HEAD']).trim(),
        digest: unkeyable.length === 0 ? digestOf(tree, inputs) : undefined,
        exit,
        fixed,
        host: hostname(),
        inputs,
        seconds,
        suite: suite.id,
        unkeyable,
    };
}
