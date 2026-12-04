import ts from 'typescript';

import { within } from '../place.ts';
import type { Rule } from '../rule.ts';
import { nodesOf, sourceOf, unwrapped } from '../syntax.ts';
import type { Tree } from '../tree.ts';
import { at, judgedProofs } from './proofs.ts';

// value: what waits for a state to come, what tolerates a difference, and the names a stream of a run goes by.
const waiting = new Set(['eventually', 'poll', 'retry', 'waitFor', 'waitUntil']);
const approximate = new Set(['toBeCloseTo']);
const streams = new Set(['golden', 'output', 'stderr', 'stdout']);
const parts = new Set(['includes', 'toContain', 'toMatch']);

const exact = 'a proof states the exact answer once';

function calleeName(node: ts.CallExpression): string {
    const callee = unwrapped(node.expression);
    if (ts.isIdentifier(callee)) {
        return callee.text;
    }
    return ts.isPropertyAccessExpression(callee) ? callee.name.text : '';
}

function asserts(body: ts.Node): boolean {
    const visit = (node: ts.Node): boolean =>
        (ts.isCallExpression(node) &&
            ts.isIdentifier(node.expression) &&
            node.expression.text === 'expect') ||
        (ts.forEachChild(node, visit) ?? false);
    return visit(body);
}

// value: the stream a call reads a part of, by its name or as a member: `stdout.includes(…)`,
// `expect(stdout).toContain(…)`, `expect(run.stderr).toContain(…)`.
function streamRead(node: ts.CallExpression): string | undefined {
    const callee = unwrapped(node.expression);
    if (!ts.isPropertyAccessExpression(callee) || !parts.has(callee.name.text)) {
        return undefined;
    }
    let of = unwrapped(callee.expression);
    if (
        ts.isCallExpression(of) &&
        ts.isIdentifier(of.expression) &&
        of.expression.text === 'expect'
    ) {
        of = unwrapped(of.arguments[0] ?? of);
    }
    const name = ts.isPropertyAccessExpression(of) ? of.name : of;
    return ts.isIdentifier(name) && streams.has(name.text) ? name.text : undefined;
}

// value: the window's proofs in a browser, which draw a page the browser lays out on its own schedule.
const drawnInABrowser = 'app/desktop/specs/website';

// value: whether a wait is a browser's wait for an element of the page it draws: a `waitFor` of a locator of the
// page, `page.locator(…).first().waitFor()`, a chain that starts at `page`, in the window's proofs in a browser; the
// page is drawn by the browser's own schedule, which no proof can hand (PLAN-TS amendment 119 (c), the window judged
// by the T5-RULES-2G read's finding 1).
function awaitsAnElement(file: string, node: ts.CallExpression): boolean {
    if (!within(file, drawnInABrowser)) {
        return false;
    }
    let located = false;
    let held = unwrapped(node.expression);
    while (ts.isPropertyAccessExpression(held) || ts.isCallExpression(held)) {
        located ||= ts.isCallExpression(held) && calleeName(held) === 'locator';
        held = unwrapped(held.expression);
    }
    return located && ts.isIdentifier(held) && held.text === 'page';
}

function said(file: string, node: ts.Node): string | undefined {
    if (
        (ts.isForStatement(node) || ts.isWhileStatement(node) || ts.isDoStatement(node)) &&
        asserts(node.statement)
    ) {
        return 'loops around an assertion in a proof: a retry hides a failure; a table is a loop over its cases, and the answer is read once';
    }
    if (!ts.isCallExpression(node)) {
        return undefined;
    }
    const name = calleeName(node);
    if (waiting.has(name) && !(name === 'waitFor' && awaitsAnElement(file, node))) {
        return `calls ${name} in a proof: a proof does not wait for a state to come; the state is handed, or the event is`;
    }
    if (approximate.has(name)) {
        return `calls ${name} in a proof: a tolerance is an answer that was not stated; state the exact one`;
    }
    const stream = streamRead(node);
    return stream === undefined
        ? undefined
        : `reads \`${stream}\` for a part of it in a proof: a stream is a golden, held whole and exact`;
}

function tolerant(tree: Tree): readonly string[] {
    return judgedProofs(tree).flatMap((file) =>
        nodesOf(sourceOf(tree, file)).flatMap((node) => {
            const words = said(file, node);
            return words === undefined ? [] : [at(file, node, `${words}: ${exact}`)];
        }),
    );
}

// invariant: a proof never retries and never tolerates: it waits for no state to come, loops around no assertion
// but over a table of cases, tolerates no difference, and reads a stream of a run whole, never for a part of it.
export const toleranceT04: Rule = {
    check: tolerant,
    id: 'T-04',
    name: 'no proof retries and none tolerates',
    protects:
        'a proof states the exact answer once: no loop around an assertion, no wait for a state to come, no closeness, and no part of a stream that is a golden',
};
