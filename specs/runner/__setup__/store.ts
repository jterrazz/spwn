import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Input } from './observe.ts';
import { digestOf } from './tree.ts';
import type { Tree } from './tree.ts';

// value: what the store keeps of one set of inputs: the inputs, how often a run on them passed and failed, and how
// long the last run took.
export interface Kept {
    readonly fails: number;
    readonly inputs: readonly Input[];
    readonly passes: number;
    readonly seconds: number;
}

export interface Hit {
    readonly digest: string;
    readonly seconds: number;
}

// value: the folder of one suite under one fixed key: the toolchain, the oracle, the runner and the command.
function folderOf(store: string, suite: string, fixed: string): string {
    return join(store, suite, fixed);
}

function keptAt(file: string): Kept | undefined {
    try {
        return JSON.parse(readFileSync(file, 'utf8')) as Kept;
    } catch {
        return undefined;
    }
}

function writeAtomically(file: string, text: string): void {
    const draft = `${file}.${process.pid}.draft`;
    writeFileSync(draft, text);
    renameSync(draft, file);
}

// invariant: a suite is flaky when declared so, or once a run passed and another failed on the same inputs; a flaky
// suite's pass is reused only after two runs passed on those inputs and none failed, never after one.
function passesNeeded(store: string, suite: string, fixed: string, declaredFlaky: boolean): number {
    return declaredFlaky || existsSync(join(folderOf(store, suite, fixed), 'flaky')) ? 2 : 1;
}

// invariant: a hit is a set of inputs kept for this suite and fixed key whose digest, valued on this tree, is the one
// the runs were keyed on, which passed as often as needed and never failed: one input valued otherwise is a miss.
export function lookup(
    store: string,
    suite: string,
    fixed: string,
    tree: Tree,
    declaredFlaky: boolean,
): Hit | undefined {
    const folder = folderOf(store, suite, fixed);
    if (!existsSync(folder)) {
        return undefined;
    }
    const needed = passesNeeded(store, suite, fixed, declaredFlaky);
    for (const name of readdirSync(folder).filter((one) => one.endsWith('.json')).toSorted()) {
        const kept = keptAt(join(folder, name));
        const digest = name.slice(0, -'.json'.length);
        if (kept === undefined || kept.fails > 0 || kept.passes < needed) {
            continue;
        }
        if (digestOf(tree, kept.inputs) === digest) {
            return { digest, seconds: kept.seconds };
        }
    }
    return undefined;
}

export interface Outcome {
    readonly inputs: readonly Input[];
    readonly passed: boolean;
    readonly seconds: number;
}

// invariant: a run is recorded under the digest of its inputs valued on the tree it ran; a failure is counted, never
// reused, and marks the suite flaky when a pass was counted on the same inputs.
export function record(store: string, suite: string, fixed: string, tree: Tree, outcome: Outcome): string {
    const folder = folderOf(store, suite, fixed);
    mkdirSync(folder, { recursive: true });
    const digest = digestOf(tree, outcome.inputs);
    const file = join(folder, `${digest}.json`);
    const before = keptAt(file) ?? { fails: 0, inputs: outcome.inputs, passes: 0, seconds: 0 };
    const kept: Kept = {
        fails: before.fails + (outcome.passed ? 0 : 1),
        inputs: outcome.inputs,
        passes: before.passes + (outcome.passed ? 1 : 0),
        seconds: outcome.seconds,
    };
    writeAtomically(file, `${JSON.stringify(kept)}\n`);
    if (kept.fails > 0 && kept.passes > 0) {
        writeFileSync(join(folder, 'flaky'), `${digest}\n`);
    }
    if (!outcome.passed) {
        contradict(folder, tree, digest);
    }
    return digest;
}

// invariant: a failure on a tree contradicts every pass kept whose inputs, valued on that same tree, match: such a
// pass would have been reused for this tree, so it is never reused again and the suite is marked flaky.
function contradict(folder: string, tree: Tree, failed: string): void {
    for (const name of readdirSync(folder).filter((one) => one.endsWith('.json'))) {
        const digest = name.slice(0, -'.json'.length);
        const kept = keptAt(join(folder, name));
        if (digest === failed || kept === undefined || kept.passes === 0) {
            continue;
        }
        if (digestOf(tree, kept.inputs) === digest) {
            writeAtomically(join(folder, name), `${JSON.stringify({ ...kept, fails: kept.fails + 1 })}\n`);
            writeFileSync(join(folder, 'flaky'), `${digest}\n`);
        }
    }
}

// value: the last measured seconds of each suite, which the shards are cut by.
export function costs(store: string): Record<string, number> {
    const file = join(store, 'costs.json');
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, number>) : {};
}

export function measured(store: string, suite: string, seconds: number): void {
    mkdirSync(store, { recursive: true });
    writeAtomically(join(store, 'costs.json'), `${JSON.stringify({ ...costs(store), [suite]: seconds })}\n`);
}
