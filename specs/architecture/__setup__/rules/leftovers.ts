import ts from 'typescript';

import type { Rule } from '../rule.ts';
import { lineOf, loading, nodesOf, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';
import { judgedProofs } from './proofs.ts';

const ends = new Set(['beforeExit', 'exit']);
const listeners = new Set(['addListener', 'on', 'once', 'prependListener', 'prependOnceListener']);
const hooks = new Set(['afterAll', 'afterEach', 'beforeAll', 'beforeEach']);
const makers = new Set(['mkdtemp', 'mkdtempSync']);
const watched = /\b(?:mkdtemp|process\b|after(?:All|Each)|before(?:All|Each))/u;

// value: a file many test files import: neither a test, nor a specification, whose one hook is its own `cleanup`.
function shared(file: string): boolean {
    return !/\.(?:test|spec|specification)\.ts$/u.test(file);
}

function textOf(node: ts.Expression | undefined): string {
    if (node === undefined) {
        return '';
    }
    return ts.isStringLiteralLike(node)
        ? node.text
        : ts.isTemplateExpression(node)
          ? node.head.text
          : '';
}

// value: whether a call listens for the end of the process of the tests: `process.once('exit', ...)`.
function listens({ arguments: given, expression }: ts.CallExpression): boolean {
    return (
        ts.isPropertyAccessExpression(expression) &&
        listeners.has(expression.name.text) &&
        expression.expression.getText() === 'process' &&
        ends.has(textOf(given[0]))
    );
}

function told(file: string, source: ts.SourceFile, call: ts.CallExpression): string {
    const name = ts.isPropertyAccessExpression(call.expression)
        ? call.expression.name.text
        : call.expression.getText();
    if (listens(call)) {
        return 'waits for the end of the process, which Bun never tells a test run: use lastingFolder of @spwn/test/run';
    }
    if (makers.has(name) && /^\/(?:private\/)?(?:var\/)?tmp\b/u.test(textOf(call.arguments[0]))) {
        return 'makes a folder outside the one of its run: join it to tmpdir()';
    }
    const registers = hooks.has(name) && ts.isIdentifier(call.expression) && loading(call);
    return registers && shared(file) && !/from 'vitest'/u.test(source.text)
        ? `registers ${name} as it loads, which runs for the first file that imports it alone: call onTestFinished where the thing is made`
        : '';
}

function saidOf(tree: Tree, file: string): readonly string[] {
    if (!watched.test(tree.files.read(file) ?? '')) {
        return [];
    }
    const source = sourceOf(tree, file);
    return nodesOf(source).flatMap((node) => {
        const said = ts.isCallExpression(node) ? told(file, source, node) : '';
        return said === '' ? [] : [`${file}: line ${String(lineOf(node))} ${said}`];
    });
}

// invariant: what a proof makes is removed by something that runs: Bun ends a test run with no `exit` event, and gives
// a hook of a shared module to one file. A folder made outside the run's own is out of sight of its last check
// (`packages/test/specs/__setup__/preload.ts`). A guest's own proofs run in a machine thrown away after them.
export const leavesNothing: Rule = {
    check(tree) {
        return judgedProofs(tree)
            .filter(
                (file) =>
                    !file.endsWith('.guest.test.ts') && !file.startsWith('packages/test/run/'),
            )
            .flatMap((file) => saidOf(tree, file));
    },
    id: 'R-08',
    name: 'a proof leaves nothing behind',
    protects:
        'the temporary folder of the bench: folders left by the proofs filled it, and the suites of others failed',
};
