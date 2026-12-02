import { fixedKey, toolchain } from './facts.ts';
import type { Result } from './job.ts';
import { lookup, record } from './store.ts';
import type { Suite } from './suites.ts';
import type { Tree } from './tree.ts';

// value: one line of a plan: a suite whose pass is reused, or one to run.
export type Line =
    | { readonly kind: 'hit'; readonly saved: number; readonly suite: string }
    | { readonly kind: 'run'; readonly suite: string };

export interface Asked {
    readonly cache: boolean;
    readonly root: string;
    readonly store: string;
    readonly suites: readonly Suite[];
    readonly tree: Tree;
}

// invariant: with the cache on, each suite is looked for under its fixed key on this tree, and a hit is not run.
export function planOf(asked: Asked): Line[] {
    const facts = toolchain(asked.root, asked.tree);
    return asked.suites.map((suite): Line => {
        const shelf = {
            fixed: fixedKey(facts, suite.id, suite.command),
            store: asked.store,
            suite: suite.id,
        };
        const hit = asked.cache ? lookup(shelf, asked.tree, suite.flaky) : undefined;
        return hit === undefined
            ? { kind: 'run', suite: suite.id }
            : { kind: 'hit', saved: hit.seconds, suite: suite.id };
    });
}

// invariant: a result is recorded on the tree of the commit it ran, and refused for any other: its inputs are valued
// on this tree, so a result of another commit would be kept under a digest it never read.
export function keep(store: string, tree: Tree, commit: string, result: Result): string {
    if (result.commit !== commit) {
        return `${result.suite}: refused, it ran ${result.commit} and this clone holds ${commit}`;
    }
    if (result.digest === undefined) {
        return `${result.suite}: not kept, ${result.unkeyable[0] ?? 'unkeyed'}`;
    }
    const outcome = { inputs: result.inputs, passed: result.exit === 0, seconds: result.seconds };
    const digest = record({ fixed: result.fixed, store, suite: result.suite }, tree, outcome);
    return `${result.suite}: ${result.exit === 0 ? 'pass' : 'failure'} kept under ${digest.slice(0, 12)}, ${result.inputs.length} inputs`;
}

function row(cells: readonly string[]): string {
    const widths = [44, 6, 9];
    return cells
        .map((cell, at) => cell.padEnd(widths[at] ?? 0))
        .join(' ')
        .trimEnd();
}

function cellsOf(line: Line, result: Result | undefined): string[] {
    if (line.kind === 'hit') {
        return [line.suite, '0', `reused, ${line.saved} s saved`];
    }
    return [
        line.suite,
        String(result?.exit ?? 'none'),
        result === undefined ? 'no result came back' : `ran in ${result.seconds} s`,
    ];
}

// invariant: the report has one line per suite of the plan, and the gate is green only when every suite run exited 0;
// a hit counts as the pass it reuses, and a suite with no result is red.
export function report(
    lines: readonly Line[],
    results: ReadonlyMap<string, Result>,
): { exit: number; text: string[] } {
    const cells = lines.map((line) => cellsOf(line, results.get(line.suite)));
    const text = [row(['suite', 'exit', 'how']), ...cells.map(row)];
    const red = cells.filter((one) => one[1] !== '0').length;
    text.push(
        `gate=${red === 0 ? 0 : 1} suites=${lines.length} reused=${lines.filter((one) => one.kind === 'hit').length} red=${red}`,
    );
    return { exit: red === 0 ? 0 : 1, text };
}
