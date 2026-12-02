import {
    closeSync,
    existsSync,
    mkdirSync,
    openSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { hostname } from 'node:os';
import { basename, dirname, join } from 'node:path';

import { fixedKey, toolchain } from './facts.ts';
import { observe } from './observe.ts';
import type { Input } from './observe.ts';
import { inputsOf, isRecord } from './store.ts';
import type { Suite } from './suites.ts';
import { traced, traceOf } from './trace.ts';
import { digestOf, keyed, treeOf } from './tree.ts';
import type { Tree } from './tree.ts';

// value: what one suite's run on one host left: its exit, how long it took, and, when it can be keyed, the fixed key
// and the inputs it read, which the store records; `unkeyable` says why a run is never reused.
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
// build of the door, each keyed another way (`observe.ts`); every other file git does not hold is removed.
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

function resolver(): (path: string) => string {
    const known = new Map<string, string>();
    const real = (path: string): string => {
        const found = known.get(path);
        if (found !== undefined || path.startsWith('/proc/')) {
            return found ?? path;
        }
        let answer: string;
        try {
            answer = realpathSync(path);
        } catch {
            const parent = dirname(path);
            answer = parent === path ? path : join(real(parent), basename(path));
        }
        known.set(path, answer);
        return answer;
    };
    return real;
}

// value: strace's arguments: follow every process, filter the calls in the kernel, print each descriptor's path and
// each name whole, and print no signal or exit.
function tracing(file: string): string[] {
    return [
        'strace',
        '-f',
        '--seccomp-bpf',
        '-y',
        '-qq',
        '-s',
        '65536',
        '-e',
        `trace=${traced.join(',')}`,
        '-e',
        'signal=none',
        '-o',
        file,
    ];
}

function traceable(): boolean {
    return process.platform === 'linux' && Bun.which('strace') !== null;
}

interface Read {
    readonly digest: string | undefined;
    readonly inputs: readonly Input[];
    readonly unkeyable: readonly string[];
}

function readTrace(root: string, tree: Tree, file: string, cleanAtStart: boolean): Read {
    const trace = traceOf(readFileSync(file, 'utf8'));
    const observation = keyed(
        observe(trace.accesses, realpathSync(root), resolver()),
        tree,
        trace.cut,
    );
    const unkeyable = cleanAtStart
        ? observation.unkeyable
        : ['the clone differed from its commit when the run began', ...observation.unkeyable];
    return {
        digest: unkeyable.length === 0 ? digestOf(tree, observation.inputs) : undefined,
        inputs: observation.inputs,
        unkeyable,
    };
}

async function execute(
    root: string,
    argv: readonly string[],
    out: string,
    id: string,
): Promise<number> {
    const log = openSync(join(out, `${id}.log`), 'w');
    const child = Bun.spawn([...argv], {
        cwd: root,
        stderr: log,
        stdin: 'ignore',
        stdout: log,
    });
    const code = await child.exited;
    closeSync(log);
    return code;
}

// invariant: a run is keyed only when it began in a clone equal to its commit and ran under strace and passed; a run
// anywhere else (no strace, macOS, the cache off) still gives its exit, and is never kept. A traced run that fails is
// run again plain in a clean clone: strace slows a suite and a clock inside it may fail, so the plain run's exit is the
// suite's; it is kept, as a failure, only when it fails too, and a plain pass is never kept.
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
    const traceFile = join(out, `${suite.id}.trace`);
    const watched = cache && traceable();
    const began = performance.now();
    const traceExit = await execute(
        root,
        [...(watched ? tracing(traceFile) : []), ...suite.command],
        out,
        suite.id,
    );
    const retried = watched && traceExit !== 0;
    if (retried) {
        clean(root);
    }
    const exit = retried ? await execute(root, suite.command, out, suite.id) : traceExit;
    const seconds = Math.round((performance.now() - began) / 100) / 10;
    const read: Read =
        watched && exit === traceExit
            ? readTrace(root, tree, traceFile, cleanAtStart)
            : {
                  digest: undefined,
                  inputs: [],
                  unkeyable: [
                      retried
                          ? 'the traced run failed, and the plain run decides its exit'
                          : cache
                            ? 'no strace on this host'
                            : 'the cache is off',
                  ],
              };
    rmSync(traceFile, { force: true });
    const result: Result = {
        commit: git(root, ['rev-parse', 'HEAD']).trim(),
        exit,
        fixed,
        host: hostname(),
        seconds,
        suite: suite.id,
        ...read,
    };
    writeFileSync(join(out, `${suite.id}.json`), `${JSON.stringify(result)}\n`);
    return result;
}

function resultOf(value: unknown): Result | undefined {
    if (!isRecord(value)) {
        return undefined;
    }
    const { commit, digest, exit, fixed, host, seconds, suite } = value;
    const inputs = inputsOf(value.inputs);
    const unkeyable = Array.isArray(value.unkeyable)
        ? value.unkeyable.filter((one): one is string => typeof one === 'string')
        : undefined;
    const texts = [commit, fixed, host, suite];
    if (
        !texts.every((one) => typeof one === 'string') ||
        inputs === undefined ||
        unkeyable === undefined
    ) {
        return undefined;
    }
    if (typeof exit !== 'number' || typeof seconds !== 'number') {
        return undefined;
    }
    return {
        commit: String(commit),
        digest: typeof digest === 'string' ? digest : undefined,
        exit,
        fixed: String(fixed),
        host: String(host),
        inputs,
        seconds,
        suite: String(suite),
        unkeyable,
    };
}

export function resultAt(file: string): Result | undefined {
    if (!existsSync(file)) {
        return undefined;
    }
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
    return resultOf(parsed);
}
