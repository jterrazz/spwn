import ts from 'typescript';

import type { Rule } from '../rule.ts';
import {
    importsOf,
    lineOf,
    loading,
    nodesOf,
    productFiles,
    rootOf,
    shadowed,
    sourceOf,
    systemModule,
    unwrapped,
} from '../syntax.ts';
import type { Tree } from '../tree.ts';
import { entries } from './composed.ts';
import { doorFace } from './doors.ts';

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
// simulation's schedule sees every one (TEST-SYSTEM 3.5).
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

// value: the constructors and literals whose value a module could change after it loads.
const containers = new Set(['Array', 'Map', 'Set', 'WeakMap', 'WeakSet']);

function container(initializer: ts.Expression | undefined): boolean {
    if (initializer === undefined) {
        return false;
    }
    const value = unwrapped(initializer);
    if (ts.isAsExpression(value) || ts.isSatisfiesExpression(value)) {
        return !ts.isConstTypeReference(value.type) && container(value.expression);
    }
    if (ts.isNewExpression(value)) {
        return ts.isIdentifier(value.expression) && containers.has(value.expression.text);
    }
    return ts.isArrayLiteralExpression(value) || ts.isObjectLiteralExpression(value);
}

const mutators = new Set([
    'add',
    'clear',
    'copyWithin',
    'delete',
    'fill',
    'pop',
    'push',
    'reverse',
    'set',
    'shift',
    'sort',
    'splice',
    'unshift',
]);

function assigning(kind: ts.SyntaxKind): boolean {
    return kind >= ts.SyntaxKind.FirstAssignment && kind <= ts.SyntaxKind.LastAssignment;
}

function reached(node: ts.Expression): boolean {
    return ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node);
}

// value: the name a node changes the value of, if it does: by a member that changes it, by an assignment, a step or
// a deletion of one of its members, or by `Object.assign` and `Object.defineProperty`.
function calledOn(node: ts.CallExpression): ts.Identifier | undefined {
    if (!ts.isPropertyAccessExpression(node.expression)) {
        return undefined;
    }
    const { expression, name } = node.expression;
    if (rootOf(expression)?.text === 'Object' && /^(?:assign|defineProperty)$/u.test(name.text)) {
        const [target] = node.arguments;
        return target === undefined ? undefined : rootOf(target);
    }
    return mutators.has(name.text) ? rootOf(expression) : undefined;
}

function stepped(node: ts.PostfixUnaryExpression | ts.PrefixUnaryExpression): boolean {
    return (
        (node.operator === ts.SyntaxKind.PlusPlusToken ||
            node.operator === ts.SyntaxKind.MinusMinusToken) &&
        reached(node.operand)
    );
}

function changes(node: ts.Node): ts.Identifier | undefined {
    if (ts.isCallExpression(node)) {
        return calledOn(node);
    }
    if (ts.isBinaryExpression(node)) {
        return assigning(node.operatorToken.kind) && reached(node.left)
            ? rootOf(node.left)
            : undefined;
    }
    if (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) {
        return stepped(node) ? rootOf(node.operand) : undefined;
    }
    return ts.isDeleteExpression(node) ? rootOf(node.expression) : undefined;
}

function local(module: string): boolean {
    return module.startsWith('.') || module.startsWith('@spwn/');
}

// value: the names a file holds at the module's level whose value a change would be the module's state: its
// containers, and the values it imports from the product.
function held(source: ts.SourceFile): ReadonlySet<string> {
    const names = new Set(
        [...importsOf(source)].filter(([, module]) => local(module)).map(([name]) => name),
    );
    for (const statement of source.statements.filter(ts.isVariableStatement)) {
        for (const each of statement.declarationList.declarations) {
            if (ts.isIdentifier(each.name) && container(each.initializer)) {
                names.add(each.name.text);
            }
        }
    }
    return names;
}

function unsettled(file: string, source: ts.SourceFile): readonly string[] {
    return source.statements.filter(ts.isVariableStatement).flatMap((statement) => {
        const keyword = statement.declarationList.getFirstToken(source)?.kind;
        const declared = statement.modifiers?.some(
            (modifier) => modifier.kind === ts.SyntaxKind.DeclareKeyword,
        );
        if (
            declared === true ||
            (keyword !== ts.SyntaxKind.LetKeyword && keyword !== ts.SyntaxKind.VarKeyword)
        ) {
            return [];
        }
        const word = keyword === ts.SyntaxKind.LetKeyword ? 'let' : 'var';
        return statement.declarationList.declarations.map(
            (each) =>
                `${file}: line ${String(lineOf(each))} binds ${each.name.getText(source)} with ${word}: ${unheld}`,
        );
    });
}

const unheld =
    "a module holds no state: what changes lives on an object a composition creates, and a module's level binds constants alone";

// value: what a file does as it loads through the runtime's globals of the world, or a function of a module of the
// runtime's own: `node:`, `bun:`, `bun`, or a module of node with no prefix.
function loads(file: string, source: ts.SourceFile): readonly string[] {
    const system = new Set(
        [...importsOf(source)].filter(([, module]) => systemModule(module)).map(([name]) => name),
    );
    return nodesOf(source).flatMap((node) => {
        if (!loading(node)) {
            return [];
        }
        if (
            ts.isPropertyAccessExpression(node) &&
            ts.isIdentifier(node.expression) &&
            /^(?:Bun|process)$/u.test(node.expression.text) &&
            !shadowed(node.expression)
        ) {
            return [
                `${file}: line ${String(lineOf(node))} reaches ${node.getText(source)} as it loads: ${quiet}`,
            ];
        }
        const callee = ts.isCallExpression(node) ? rootOf(node.expression) : undefined;
        return callee !== undefined && system.has(callee.text) && !shadowed(callee)
            ? [`${file}: line ${String(lineOf(node))} calls ${callee.text} as it loads: ${quiet}`]
            : [];
    });
}

const quiet =
    'a module does nothing to the world as it loads: the process, Bun and the modules of the system are reached by code a composition runs';

function changed(file: string, source: ts.SourceFile): readonly string[] {
    const names = held(source);
    return nodesOf(source).flatMap((node) => {
        const name = changes(node);
        return name !== undefined && names.has(name.text) && !shadowed(name)
            ? [`${file}: line ${String(lineOf(node))} changes ${name.text}: ${unheld}`]
            : [];
    });
}

// value: the entries of the shipped programs, and the face that loads the native door.
function programs(tree: Tree): ReadonlySet<string> {
    return new Set([...entries(tree), doorFace]);
}

// invariant: a module of the product holds no state and does nothing as it loads: no `let` or `var` at its level, no
// container or imported value it changes, and no reach into the process, Bun or a module of the system but from a
// function. An entry of a shipped program, and the face that loads the door, are the program's own level, and may
// reach the world as they load (TEST-SYSTEM 3.5).
export const stateless: Rule = {
    check(tree) {
        const own = programs(tree);
        return productFiles(tree).flatMap((file) => {
            const source = sourceOf(tree, file);
            return [
                ...unsettled(file, source),
                ...changed(file, source),
                ...(own.has(file) ? [] : loads(file, source)),
            ];
        });
    },
    id: 'I-24',
    name: 'a module holds no state',
    protects:
        'what a module holds is the same however many times and in whatever order the proofs compose it, so two worlds composed in one process never share a value and a simulation replays from its seed alone',
};
