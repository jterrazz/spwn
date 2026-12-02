import ts from 'typescript';

import { isScript, walk } from '../place.ts';
import type { Rule } from '../rule.ts';
import { lineOf, nodesOf, rootOf, shadowed, sourceOf } from '../syntax.ts';
import { artefact } from '../tree.ts';
import type { Tree } from '../tree.ts';

// value: the folder of what the port leaves behind, whose files this rule does not judge.
const leaving = '__legacy__';

// value: the globals of the language, whose members and prototypes no file of the repository changes.
const builtins: ReadonlySet<string> = new Set([
    'Array',
    'ArrayBuffer',
    'BigInt',
    'Boolean',
    'Date',
    'Error',
    'Function',
    'globalThis',
    'Intl',
    'JSON',
    'Map',
    'Math',
    'Number',
    'Object',
    'Promise',
    'Proxy',
    'Reflect',
    'RegExp',
    'Set',
    'String',
    'Symbol',
    'TypeError',
    'Uint8Array',
    'WeakMap',
    'WeakRef',
    'WeakSet',
]);

// value: the functions that write a property of the object they are handed first.
const writers = new Map([
    ['Object', new Set(['assign', 'defineProperties', 'defineProperty', 'setPrototypeOf'])],
    ['Reflect', new Set(['defineProperty', 'deleteProperty', 'set', 'setPrototypeOf'])],
]);

const why =
    'a built-in is the same for every proof and every module of the process, and a proof that patches one makes every check that stands on it say what the proof wants';

function assigning(kind: ts.SyntaxKind): boolean {
    return kind >= ts.SyntaxKind.FirstAssignment && kind <= ts.SyntaxKind.LastAssignment;
}

function reached(node: ts.Expression): readonly string[] {
    const names: string[] = [];
    let at: ts.Expression = node;
    while (
        ts.isPropertyAccessExpression(at) ||
        ts.isElementAccessExpression(at) ||
        ts.isParenthesizedExpression(at) ||
        ts.isNonNullExpression(at)
    ) {
        if (ts.isPropertyAccessExpression(at)) {
            names.push(at.name.text);
        } else if (
            ts.isElementAccessExpression(at) &&
            ts.isStringLiteralLike(at.argumentExpression)
        ) {
            names.push(at.argumentExpression.text);
        }
        at = at.expression;
    }
    return names;
}

// value: whether an expression reaches the prototype of a built-in, or the global object itself: what every check of
// the process stands on. A member of a namespace as `Intl` or `Math` is a test's seam, and no check stands on it.
function builtin(node: ts.Expression): boolean {
    const root = rootOf(node);
    if (root === undefined || !builtins.has(root.text) || shadowed(root)) {
        return false;
    }
    const names = reached(node);
    return root.text === 'globalThis' || names.includes('prototype') || names.includes('__proto__');
}

function writing(call: ts.CallExpression): boolean {
    const { expression } = call;
    if (!ts.isPropertyAccessExpression(expression) || !ts.isIdentifier(expression.expression)) {
        return false;
    }
    const [target] = call.arguments;
    return (
        writers.get(expression.expression.text)?.has(expression.name.text) === true &&
        target !== undefined &&
        builtin(target)
    );
}

function changes(node: ts.Node): boolean {
    if (ts.isBinaryExpression(node)) {
        return (
            assigning(node.operatorToken.kind) &&
            (ts.isPropertyAccessExpression(node.left) || ts.isElementAccessExpression(node.left)) &&
            builtin(node.left)
        );
    }
    if (ts.isDeleteExpression(node)) {
        return builtin(node.expression);
    }
    return ts.isCallExpression(node) && writing(node);
}

function files(tree: Tree): readonly string[] {
    return tree.files
        .list('')
        .filter((entry) => entry.name !== leaving && !artefact(entry.name))
        .flatMap((entry) => {
            if (entry.folder) {
                return walk(tree, entry.name, isScript);
            }
            return isScript(entry.name) ? [entry.name] : [];
        });
}

// invariant: no TypeScript of the repository assigns to, deletes from or defines a property of the prototype of a global
// built-in or of the global object (`WeakSet.prototype.has = ...`, `Object.prototype.x = ...`, `globalThis.fetch = ...`,
// `Object.assign` and `Object.defineProperty` handed one): a check that stands on the language is then the one the
// proof chose. What no syntax holds: a built-in reached through a variable or a function that is handed it, and a
// member of a namespace as `Intl`, which a test replaces as a seam and no check stands on.
export const unpatched: Rule = {
    check(tree) {
        return files(tree).flatMap((file) => {
            const source = sourceOf(tree, file);
            return nodesOf(source)
                .filter(changes)
                .map((node) => `${file}: line ${String(lineOf(node))} changes a built-in: ${why}`);
        });
    },
    id: 'I-29',
    name: 'no file changes a built-in',
    protects:
        'the strictness the emulator holds, and every other check of the repository, cannot be turned off by a proof that patches the language under it',
};
