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

// value: the literals whose value no code can change: a primitive, a text, or `undefined`.
const primitives = new Set([
    ts.SyntaxKind.BigIntLiteral,
    ts.SyntaxKind.FalseKeyword,
    ts.SyntaxKind.NoSubstitutionTemplateLiteral,
    ts.SyntaxKind.NullKeyword,
    ts.SyntaxKind.NumericLiteral,
    ts.SyntaxKind.StringLiteral,
    ts.SyntaxKind.TemplateExpression,
    ts.SyntaxKind.TrueKeyword,
]);

// value: whether a binding at the module's level holds a value no code can change: a primitive literal, or a table
// frozen by `as const`. Any other value, a function and a class included, is held, so that a change to it is seen.
function settled(initializer: ts.Expression | undefined): boolean {
    if (initializer === undefined) {
        return false;
    }
    const value = unwrapped(initializer);
    if (ts.isAsExpression(value) || ts.isSatisfiesExpression(value)) {
        return ts.isConstTypeReference(value.type) || settled(value.expression);
    }
    if (ts.isPrefixUnaryExpression(value)) {
        return settled(value.operand);
    }
    return primitives.has(value.kind) || (ts.isIdentifier(value) && value.text === 'undefined');
}

function boundNames(name: ts.BindingName): readonly string[] {
    if (ts.isIdentifier(name)) {
        return [name.text];
    }
    return name.elements.flatMap((element) =>
        ts.isOmittedExpression(element) ? [] : boundNames(element.name),
    );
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

function isStatic(member: ts.Node): boolean {
    return (
        ts.isClassStaticBlockDeclaration(member) ||
        (ts.canHaveModifiers(member) &&
            (ts.getModifiers(member) ?? []).some(
                (modifier) => modifier.kind === ts.SyntaxKind.StaticKeyword,
            ))
    );
}

// value: the class a `this` stands for where a static member of a class at the module's level says it; an arrow
// function keeps the `this` around it, any other function or class gives its own.
function staticOwner(node: ts.Node): ts.Identifier | undefined {
    let up = node.parent;
    while (
        ts.isArrowFunction(up) ||
        !(ts.isFunctionLike(up) || ts.isClassElement(up) || ts.isSourceFile(up))
    ) {
        up = up.parent;
    }
    return ts.isClassElement(up) && isStatic(up) && ts.isClassDeclaration(up.parent)
        ? up.parent.name
        : undefined;
}

// value: the name an expression changes the value of: its root, or the class a static member's `this` stands for.
function ownerOf(node: ts.Expression): ts.Identifier | undefined {
    let at = node;
    while (
        ts.isPropertyAccessExpression(at) ||
        ts.isElementAccessExpression(at) ||
        ts.isParenthesizedExpression(at) ||
        ts.isNonNullExpression(at)
    ) {
        at = at.expression;
    }
    if (ts.isIdentifier(at)) {
        return at;
    }
    return at.kind === ts.SyntaxKind.ThisKeyword ? staticOwner(at) : undefined;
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
        return target === undefined ? undefined : ownerOf(target);
    }
    return mutators.has(name.text) ? ownerOf(expression) : undefined;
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
            ? ownerOf(node.left)
            : undefined;
    }
    if (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) {
        return stepped(node) ? ownerOf(node.operand) : undefined;
    }
    return ts.isDeleteExpression(node) ? ownerOf(node.expression) : undefined;
}

function local(module: string): boolean {
    return module.startsWith('.') || module.startsWith('@spwn/');
}

// value: the names a file holds at the module's level whose value a change would be the module's state: every binding
// but a primitive literal and an `as const` table, its functions and classes, whose static fields are their state,
// and the values it imports from the product.
function held(source: ts.SourceFile): ReadonlySet<string> {
    const names = new Set(
        [...importsOf(source)].filter(([, module]) => local(module)).map(([name]) => name),
    );
    const changeable = source.statements
        .filter(ts.isVariableStatement)
        .flatMap((statement) => statement.declarationList.declarations)
        .filter((each) => !settled(each.initializer))
        .flatMap((each) => boundNames(each.name));
    for (const name of changeable) {
        names.add(name);
    }
    for (const statement of source.statements) {
        if (
            (ts.isClassDeclaration(statement) || ts.isFunctionDeclaration(statement)) &&
            statement.name !== undefined
        ) {
            names.add(statement.name.text);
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

// invariant: a module of the product holds no state and does nothing as it loads: no `let` or `var` at its level; no
// binding of its level but a primitive literal or an `as const` table, no function or class, and no value it imports
// from the product, that any code changes by a member, an assignment, a step or a deletion, a static field changed
// through its class or through `this` in a static member included; and no reach into the process, Bun or a module
// of the runtime's own but from a function. An entry of a shipped program, and the face that loads the door, are the
// program's own level, and may reach the world as they load (TEST-SYSTEM 3.5). What no syntax holds: a `let` inside
// a closure the module's level keeps, as a counter an immediately called function returns; a value changed through
// another name, a function it is handed, or a method that is none of the mutators named; and the place a global
// pattern keeps between two searches.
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
