import ts from 'typescript';

import type { Rule } from '../rule.ts';
import { lineOf, nodesOf, productFiles, sourceOf, unwrapped } from '../syntax.ts';

const dropped =
    'a promise is awaited, returned, or handed to a function typed to take one, never dropped';

// value: the members of a promise that answer another promise, which a statement of their own drops.
const chained = new Set(['catch', 'finally', 'then']);

function unawaited(node: ts.Node): string | undefined {
    if (ts.isVoidExpression(node)) {
        return 'void';
    }
    if (!ts.isExpressionStatement(node)) {
        return undefined;
    }
    const said = unwrapped(node.expression);
    return ts.isCallExpression(said) &&
        ts.isPropertyAccessExpression(said.expression) &&
        chained.has(said.expression.name.text)
        ? `.${said.expression.name.text} as a statement`
        : undefined;
}

// invariant: no product file lets a promise float. The toolchain's type-aware `typescript/no-floating-promises`
// refuses a promise a statement drops; this refuses the two forms it lets pass, `void` and a statement that ends in
// `.then`, `.catch` or `.finally`, so that every promise of the product settles where some code awaits it and a
// simulation's schedule sees every one (TEST-SYSTEM 3.5). Neither this nor the toolchain holds a promise bound to a
// `const` that no code awaits, nor one dropped as the left operand of a comma.
export const awaited: Rule = {
    check(tree) {
        return productFiles(tree).flatMap((file) =>
            nodesOf(sourceOf(tree, file)).flatMap((node) => {
                const form = unawaited(node);
                return form === undefined
                    ? []
                    : [`${file}: line ${String(lineOf(node))} says ${form}: ${dropped}`];
            }),
        );
    },
    id: 'I-23',
    name: 'no floating promise',
    protects:
        'every promise of the product is awaited, returned or handed on, so no work runs on after the code that started it and a simulated schedule orders every one',
};
