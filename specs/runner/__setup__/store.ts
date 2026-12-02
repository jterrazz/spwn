import {
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    renameSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import type { Input } from './observe.ts';
import { digestOf } from './tree.ts';
import type { Tree } from './tree.ts';

// value: what the store keeps of one set of inputs: the inputs, how often a run on them passed and failed, and how
// long the last run took.
interface Kept {
    readonly fails: number;
    readonly inputs: readonly Input[];
    readonly passes: number;
    readonly seconds: number;
}

export interface Hit {
    readonly digest: string;
    readonly seconds: number;
}

// value: the place of one suite's passes in a store, under one fixed key: the toolchain, the oracle, the runner and
// the command.
export interface Shelf {
    readonly fixed: string;
    readonly store: string;
    readonly suite: string;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const kinds = new Set(['entry', 'names', 'refs', 'tree']);

export function inputsOf(value: unknown): Input[] | undefined {
    if (!Array.isArray(value)) {
        return undefined;
    }
    const inputs = value.filter(
        (one): one is Input =>
            isRecord(one) &&
            typeof one.path === 'string' &&
            typeof one.kind === 'string' &&
            kinds.has(one.kind),
    );
    return inputs.length === value.length ? inputs : undefined;
}

function keptOf(value: unknown): Kept | undefined {
    if (!isRecord(value)) {
        return undefined;
    }
    const { fails, passes, seconds } = value;
    const inputs = inputsOf(value.inputs);
    if (typeof fails !== 'number' || typeof passes !== 'number' || typeof seconds !== 'number') {
        return undefined;
    }
    return inputs === undefined ? undefined : { fails, inputs, passes, seconds };
}

function parsedAt(file: string): unknown {
    try {
        const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
        return parsed;
    } catch {
        return undefined;
    }
}

function folderOf(shelf: Shelf): string {
    return join(shelf.store, shelf.suite, shelf.fixed);
}

function writeAtomically(file: string, text: string): void {
    const draft = `${file}.${process.pid}.draft`;
    writeFileSync(draft, text);
    renameSync(draft, file);
}

function keptFiles(folder: string): { digest: string; file: string; kept: Kept | undefined }[] {
    return readdirSync(folder)
        .filter((one) => one.endsWith('.json'))
        .toSorted()
        .map((name) => ({
            digest: name.slice(0, -'.json'.length),
            file: join(folder, name),
            kept: keptOf(parsedAt(join(folder, name))),
        }));
}

// invariant: a suite is flaky when declared so, or once a run passed and another failed on the same inputs; a flaky
// suite's pass is reused only after two runs passed on those inputs and none failed, never after one. A hit is a set
// of inputs kept on this shelf whose digest, valued on this tree, is the one its runs were keyed on, which passed as
// often as needed and never failed: one input valued otherwise is a miss.
export function lookup(shelf: Shelf, tree: Tree, declaredFlaky: boolean): Hit | undefined {
    const folder = folderOf(shelf);
    if (!existsSync(folder)) {
        return undefined;
    }
    const needed = declaredFlaky || existsSync(join(folder, 'flaky')) ? 2 : 1;
    for (const { digest, kept } of keptFiles(folder)) {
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
export function record(shelf: Shelf, tree: Tree, outcome: Outcome): string {
    const folder = folderOf(shelf);
    mkdirSync(folder, { recursive: true });
    const digest = digestOf(tree, outcome.inputs);
    const file = join(folder, `${digest}.json`);
    const before = keptOf(parsedAt(file)) ?? { fails: 0, passes: 0 };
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
    for (const { digest, file, kept } of keptFiles(folder)) {
        if (digest === failed || kept === undefined || kept.passes === 0) {
            continue;
        }
        if (digestOf(tree, kept.inputs) === digest) {
            writeAtomically(file, `${JSON.stringify({ ...kept, fails: kept.fails + 1 })}\n`);
            writeFileSync(join(folder, 'flaky'), `${digest}\n`);
        }
    }
}

// value: the last measured seconds of each suite, which the shards are cut by.
export function costs(store: string): Record<string, number> {
    const parsed = parsedAt(join(store, 'costs.json'));
    if (!isRecord(parsed)) {
        return {};
    }
    return Object.fromEntries(
        Object.entries(parsed).filter(
            (entry): entry is [string, number] => typeof entry[1] === 'number',
        ),
    );
}

export function measured(store: string, suite: string, seconds: number): void {
    mkdirSync(store, { recursive: true });
    writeAtomically(
        join(store, 'costs.json'),
        `${JSON.stringify({ ...costs(store), [suite]: seconds })}\n`,
    );
}
