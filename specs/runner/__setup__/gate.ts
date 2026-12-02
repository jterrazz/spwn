import { existsSync } from 'node:fs';

import { fixedKey, toolchain } from './facts.ts';
import type { Result } from './job.ts';
import { shard } from './shard.ts';
import type { Host, Job } from './shard.ts';
import { costs, lookup, measured, record } from './store.ts';
import type { Suite } from './suites.ts';
import type { Tree } from './tree.ts';

// value: one line of a plan: a suite whose pass is reused, one placed on a host, or one no host of its class can take.
export type Line =
    | { readonly kind: 'hit'; readonly saved: number; readonly suite: string }
    | { readonly heavy: boolean; readonly host: string; readonly kind: 'run'; readonly suite: string }
    | { readonly kind: 'unplaced'; readonly suite: string };

export interface Asked {
    readonly cache: boolean;
    readonly hosts: readonly Host[];
    readonly root: string;
    readonly store: string;
    readonly suites: readonly Suite[];
    readonly tree: Tree;
}

// invariant: with the cache on, each suite is looked for under its fixed key on this tree, and a hit is not run; the
// rest are cut over the hosts by their last measured seconds, or the suite's own when the store has none.
export function planOf(asked: Asked): Line[] {
    const lines: Line[] = [];
    const facts = toolchain(asked.root, asked.tree);
    const last = costs(asked.store);
    const jobs: Job[] = [];
    for (const suite of asked.suites) {
        const fixed = fixedKey(facts, suite.id, suite.command);
        const hit = asked.cache ? lookup(asked.store, suite.id, fixed, asked.tree, suite.flaky) : undefined;
        if (hit === undefined) {
            jobs.push({ class: suite.class, heavy: suite.heavy, id: suite.id, seconds: last[suite.id] ?? suite.seconds });
        } else {
            lines.push({ kind: 'hit', saved: hit.seconds, suite: suite.id });
        }
    }
    const plan = shard(jobs, asked.hosts);
    for (const placed of plan.placed) {
        lines.push({ heavy: placed.heavy, host: placed.host, kind: 'run', suite: placed.id });
    }
    for (const suite of plan.unplaced) {
        lines.push({ kind: 'unplaced', suite });
    }
    return lines;
}

export function lineText(line: Line): string {
    if (line.kind === 'hit') {
        return `hit ${line.suite} ${line.saved}`;
    }
    return line.kind === 'run' ? `run ${line.host} ${line.suite} ${line.heavy ? 1 : 0}` : `unplaced ${line.suite}`;
}

export function lineOf(text: string): Line | undefined {
    const [kind, first = '', second = '', third = ''] = text.trim().split(' ');
    if (kind === 'hit') {
        return { kind, saved: Number(second), suite: first };
    }
    if (kind === 'run') {
        return { heavy: third === '1', host: first, kind, suite: second };
    }
    return kind === 'unplaced' ? { kind, suite: first } : undefined;
}

// invariant: a result is recorded on the tree of the commit it ran, and refused for any other: its inputs are valued
// on this tree, so a result of another commit would be kept under a digest it never read.
export function keep(store: string, tree: Tree, commit: string, result: Result): string {
    if (result.commit !== commit) {
        return `${result.suite}: refused, it ran ${result.commit} and this clone holds ${commit}`;
    }
    measured(store, result.suite, result.seconds);
    if (result.digest === undefined) {
        return `${result.suite}: not kept, ${result.unkeyable[0] ?? 'unkeyed'}`;
    }
    const outcome = { inputs: result.inputs, passed: result.exit === 0, seconds: result.seconds };
    const digest = record(store, result.suite, result.fixed, tree, outcome);
    return `${result.suite}: ${result.exit === 0 ? 'pass' : 'failure'} kept under ${digest.slice(0, 12)}, ${result.inputs.length} inputs`;
}

function row(cells: readonly string[]): string {
    const widths = [20, 24, 6, 9];
    return cells.map((cell, at) => cell.padEnd(widths[at] ?? 0)).join(' ').trimEnd();
}

// invariant: the report has one line per suite of the plan, and the gate is green only when every suite run exited 0
// and none was left unplaced; a hit counts as the pass it reuses, and a suite with no result is red.
export function report(lines: readonly Line[], results: ReadonlyMap<string, Result>): { exit: number; text: string[] } {
    const text = [row(['suite', 'host', 'exit', 'seconds', 'how'])];
    let red = 0;
    for (const line of lines) {
        if (line.kind === 'hit') {
            text.push(row([line.suite, '-', '0', '0', `reused, ${line.saved} s saved`]));
            continue;
        }
        const result = results.get(line.suite);
        const exit = line.kind === 'unplaced' ? 'none' : String(result?.exit ?? 'none');
        red += exit === '0' ? 0 : 1;
        const how = line.kind === 'unplaced' ? 'no host of its class' : keptHow(result);
        text.push(row([line.suite, line.kind === 'run' ? line.host : '-', exit, String(result?.seconds ?? '-'), how]));
    }
    text.push(`gate=${red === 0 ? 0 : 1} suites=${lines.length} reused=${lines.filter((one) => one.kind === 'hit').length} red=${red}`);
    return { exit: red === 0 ? 0 : 1, text };
}

function keptHow(result: Result | undefined): string {
    if (result === undefined) {
        return 'no result came back';
    }
    return result.digest === undefined ? `ran, not kept: ${result.unkeyable[0] ?? ''}` : 'ran, keyed';
}

export function marked(): boolean {
    return existsSync('/var/tmp/spwn-proof-guest');
}
