import ts from 'typescript';

import { formOf, inType } from '../globals.ts';
import { factsOf } from '../graph.ts';
import { extensions, within } from '../place.ts';
import { lineOf, nodesOf, productFiles, shadowed, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';

// value: the globals of time, chance and the world; `Intl`'s formatters and `Temporal.Now` read the wall clock, and
// `Function` and `eval` run text no rule reads.
const timed = new Set([
    'Atomics',
    'Date',
    'EventSource',
    'Function',
    'Intl',
    'Math.random',
    'Temporal',
    'WebSocket',
    'Worker',
    'clearImmediate',
    'clearInterval',
    'clearTimeout',
    'crypto',
    'eval',
    'fetch',
    'navigator',
    'performance',
    'setImmediate',
    'setInterval',
    'setTimeout',
]);

export function worldly(global: string): boolean {
    return timed.has(global) || /^(?:Bun|process|global|globalThis|module|self)\b/u.test(global);
}

const waited =
    'an extension keeps no time, network or program of its own: declare a job with `every` and `why`, and reach the machine through the handle it is given';

// value: the globals of time an extension's own file may say: they make a date of the moment it is told.
const dated = new Set(['Date', 'Intl']);

// value: whether an identifier names a value where it stands, neither a name it gives nor a type.
export function referred(node: ts.Identifier): boolean {
    const named =
        !ts.isShorthandPropertyAssignment(node.parent) && Reflect.get(node.parent, 'name') === node;
    return !named && !inType(node) && !shadowed(node);
}

// value: how a file says `AbortSignal` where it reaches the wall clock: `.timeout`, or held whole; none otherwise.
export function signal(node: ts.Identifier, form: string): string {
    if (form.startsWith('.') && form !== '.timeout') {
        return '';
    }
    const checked =
        ts.isBinaryExpression(node.parent) &&
        node.parent.operatorToken.kind === ts.SyntaxKind.InstanceOfKeyword;
    return checked ? '' : `says AbortSignal${form}`;
}

// value: the members that run a function when a signal ends.
const listens = new Set(['addEventListener', 'onabort']);

// invariant: `AbortSignal.timeout` bounds a run and nothing else: a file that says it and listens to a signal holds a
// timer, which could start itself again at each end.
function ticking(tree: Tree, file: string): readonly string[] {
    const nodes = nodesOf(sourceOf(tree, file));
    const timer = nodes.some(
        (node) =>
            ts.isIdentifier(node) &&
            node.text === 'AbortSignal' &&
            referred(node) &&
            signal(node, formOf(node)) !== '',
    );
    const heard = nodes.find(
        (node) => (ts.isIdentifier(node) || ts.isStringLiteral(node)) && listens.has(node.text),
    );
    return timer && heard !== undefined
        ? [
              `${file}: line ${String(lineOf(heard))} listens to a signal beside AbortSignal.timeout: ${waited}`,
          ]
        : [];
}

// value: what an extension's own files reach that would run beside the engine's beat.
export function besides(tree: Tree): readonly string[] {
    return extensions(tree)
        .flatMap((brick) => productFiles(tree).filter((file) => within(file, brick)))
        .flatMap((file) => [
            ...factsOf(tree, file)
                .globals.filter((global) => worldly(global) && !dated.has(global))
                .map((global) => `${file}: says ${global}: ${waited}`),
            ...ticking(tree, file),
        ]);
}
