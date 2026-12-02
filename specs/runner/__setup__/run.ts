import { readFileSync } from 'node:fs';
import { cpus, hostname, loadavg } from 'node:os';
import { join } from 'node:path';

import { keep, lineOf, lineText, marked, planOf, report } from './gate.ts';
import type { Line } from './gate.ts';
import { clean, resultAt, runJob } from './job.ts';
import type { Result } from './job.ts';
import { hostOf } from './shard.ts';
import type { Host } from './shard.ts';
import { suiteNamed, suites } from './suites.ts';
import type { HostClass, Suite } from './suites.ts';
import { treeOf } from './tree.ts';

const root = join(import.meta.dirname, '../../..');
const [verb = '', ...rest] = process.argv.slice(2);

function option(name: string, fallback: string): string {
    const at = rest.indexOf(`--${name}`);
    return at === -1 ? fallback : (rest[at + 1] ?? fallback);
}

function positional(): string[] {
    return rest.filter(
        (arg, at) => !arg.startsWith('--') && !(rest[at - 1] ?? '').startsWith('--'),
    );
}

function say(lines: readonly string[]): void {
    for (const line of lines) {
        process.stdout.write(`${line}\n`);
    }
}

const dirty =
    'the runner runs on a clone equal to its commit: commit or stash first, as the clean before each suite removes the rest';

function equalToCommit(): boolean {
    return (
        Bun.spawnSync(['git', 'status', '--porcelain'], { cwd: root }).stdout.toString().trim() ===
        ''
    );
}

function refuse(text: string): number {
    process.stderr.write(`refused: ${text}\n`);
    return 2;
}

function chosen(): string | Suite[] {
    const only = option('only', '');
    if (only === '') {
        return [...suites];
    }
    const named = only.split(',').map((id) => suiteNamed(id) ?? id);
    const unknown = named.filter((one) => typeof one === 'string');
    return unknown.length > 0
        ? `no suite is named ${unknown.join(', ')}`
        : named.filter((one) => typeof one !== 'string');
}

function thisHost(): Host {
    const classes: HostClass[] =
        process.platform === 'darwin'
            ? marked()
                ? ['macos-marked']
                : []
            : ['linux-any', ...(marked() ? ['linux-marked' as const] : [])];
    return { classes, cores: cpus().length, load: loadavg()[0] ?? 0, name: hostname() };
}

function plan(hosts: readonly Host[]): Line[] | string {
    const picked = chosen();
    if (typeof picked === 'string') {
        return picked;
    }
    const cache = option('cache', 'on') === 'on';
    return planOf({
        cache,
        hosts,
        root,
        store: option('store', ''),
        suites: picked,
        tree: treeOf(root),
    });
}

async function job(): Promise<number> {
    const suite = suiteNamed(positional()[0] ?? '');
    if (suite === undefined) {
        return refuse(`job names one suite of ${suites.map((one) => one.id).join(', ')}`);
    }
    if (!equalToCommit()) {
        return refuse(dirty);
    }
    if (option('clean', 'on') === 'on') {
        clean(root);
    }
    const result = await runJob(
        root,
        suite,
        option('out', join(root, '.artifacts/runner')),
        option('cache', 'on') === 'on',
    );
    say([
        `${suite.id} exit=${result.exit} seconds=${result.seconds} ${result.digest === undefined ? 'unkeyed' : 'keyed'}`,
    ]);
    return result.exit;
}

function recordAll(): number {
    const tree = treeOf(root);
    const commit = Bun.spawnSync(['git', 'rev-parse', 'HEAD'], { cwd: root })
        .stdout.toString()
        .trim();
    for (const file of positional()) {
        const result = resultAt(file);
        say([
            result === undefined
                ? `${file}: no result`
                : keep(option('store', ''), tree, commit, result),
        ]);
    }
    return 0;
}

function reportAll(): number {
    const [planFile = '', ...files] = positional();
    const lines = readFileSync(planFile, 'utf8')
        .split('\n')
        .map(lineOf)
        .filter((one) => one !== undefined);
    const results = new Map<string, Result>();
    for (const result of files.map(resultAt)) {
        if (result !== undefined) {
            results.set(result.suite, result);
        }
    }
    const told = report(lines, results);
    say(told.text);
    return told.exit;
}

// invariant: `local` is `make run` on one host: the suites of this host's classes, looked up, the misses run one after
// the other in this clone, each from a clean one, recorded, and reported, each suite's log in `<store>/last/`; it
// refuses a clone that differs from its commit, since the clean between two suites would remove what differs.
async function local(): Promise<number> {
    if (!equalToCommit()) {
        return refuse(dirty);
    }
    const host = thisHost();
    const lines = plan([host]);
    if (typeof lines === 'string') {
        return refuse(lines);
    }
    const out = join(option('store', ''), 'last');
    const results = new Map<string, Result>();
    for (const line of lines.filter((one) => one.kind === 'run')) {
        const suite = suiteNamed(line.suite);
        if (suite !== undefined) {
            clean(root);
            results.set(suite.id, await runJob(root, suite, out, option('cache', 'on') === 'on'));
        }
    }
    clean(root);
    const tree = treeOf(root);
    const store = option('store', '');
    say([...results.values()].map((result) => keep(store, tree, result.commit, result)));
    const told = report(lines, results);
    say(told.text);
    return told.exit;
}

async function answer(): Promise<number> {
    if (verb !== 'job' && verb !== 'report' && option('store', '') === '') {
        return refuse('--store names the folder of kept passes, as --store ~/.cache/spwn-tests');
    }
    if (verb === 'plan') {
        const lines = plan(
            option('hosts', '')
                .split(',')
                .filter((one) => one !== '')
                .map(hostOf),
        );
        if (typeof lines === 'string') {
            return refuse(lines);
        }
        say(lines.map(lineText));
        return 0;
    }
    const verbs: Record<string, () => number | Promise<number>> = {
        job,
        local,
        record: recordAll,
        report: reportAll,
    };
    const run = verbs[verb];
    return run === undefined
        ? refuse('the verb is plan, job, record, report or local')
        : await run();
}

process.exitCode = await answer();
