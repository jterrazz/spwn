import { join } from 'node:path';

import { keep, planOf, report } from './gate.ts';
import { graphOf } from './inputs.ts';
import { clean, runJob } from './job.ts';
import type { Result } from './job.ts';
import { suitesOf } from './suites.ts';
import type { Suite } from './suites.ts';
import { treeOf } from './tree.ts';

const root = join(import.meta.dirname, '../../..');
const rest = process.argv.slice(2);

function option(name: string, fallback: string): string {
    const at = rest.indexOf(`--${name}`);
    return at === -1 ? fallback : (rest[at + 1] ?? fallback);
}

function say(lines: readonly string[]): void {
    for (const line of lines) {
        process.stdout.write(`${line}\n`);
    }
}

function refuse(text: string): number {
    process.stderr.write(`refused: ${text}\n`);
    return 2;
}

function chosen(all: readonly Suite[]): string | Suite[] {
    const only = option('only', '');
    if (only === '') {
        return [...all];
    }
    const ids = only.split(',');
    const unknown = ids.filter((id) => !all.some((suite) => suite.id === id));
    return unknown.length > 0
        ? `no suite is named ${unknown.join(', ')}`
        : all.filter((suite) => ids.includes(suite.id));
}

// invariant: `make run` is the gate on this host: the suites of the tree, each looked up under its declared key, the
// misses run one after the other in this clone, each from a clean one, recorded, and reported, each suite's log in
// `<store>/last/`; it refuses a clone that differs from its commit, since the clean between two suites would remove
// what differs.
async function local(): Promise<number> {
    const store = option('store', '');
    if (store === '') {
        return refuse('--store names the folder of kept passes, as --store ~/.cache/spwn-tests');
    }
    if (
        Bun.spawnSync(['git', 'status', '--porcelain'], { cwd: root }).stdout.toString().trim() !==
        ''
    ) {
        return refuse('the runner runs on a clone equal to its commit: commit or stash first');
    }
    const tree = treeOf(root);
    const picked = chosen(suitesOf(tree, [...graphOf(root, tree).needs.keys()]));
    if (typeof picked === 'string') {
        return refuse(picked);
    }
    const cache = option('cache', 'on') === 'on';
    const lines = planOf({ cache, root, store, suites: picked, tree });
    const results = new Map<string, Result>();
    for (const line of lines.filter((one) => one.kind === 'run')) {
        const suite = picked.find((one) => one.id === line.suite);
        if (suite !== undefined) {
            clean(root);
            results.set(suite.id, await runJob(root, suite, join(store, 'last'), cache));
        }
    }
    clean(root);
    say([...results.values()].map((result) => keep(store, tree, result.commit, result)));
    const told = report(lines, results);
    say(told.text);
    return told.exit;
}

process.exitCode = await local();
