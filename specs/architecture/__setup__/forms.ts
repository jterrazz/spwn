import ts from 'typescript';

import { bindingOf, constant } from './scope.ts';
import type { Binding } from './scope.ts';

// value: where an imported name comes from, as the rule that follows values reads it: allowed whole, refused whole, or
// a binding of another file to follow.
export type Origin = (file: string, module: string, name: string) => Binding | boolean;

// value: what a parameter was handed by the call being followed: an expression said where the call stands, or several
// for a rest parameter, each with the bindings it is read in.
export type Bound =
    | { readonly all: readonly ts.Expression[]; readonly env: Env }
    | { readonly at: ts.Expression | undefined; readonly env: Env };

export type Env = ReadonlyMap<ts.ParameterDeclaration, Bound>;

// value: the judgements one module hands the other, so the two read each other without importing each other.
export type Judge = {
    readonly allowed: (node: ts.Expression, env: Env, flow: Flow) => boolean;
    readonly bindingAllowed: (binding: Binding, env: Env, flow: Flow) => boolean;
    readonly classAllowed: (cls: ts.ClassDeclaration, args: Call, flow: Flow) => boolean;
    readonly held: (fn: ts.FunctionLikeDeclaration, env: Env, flow: Flow) => boolean;
    readonly memberAllowed: (member: ts.ObjectLiteralElementLike, env: Env, flow: Flow) => boolean;
    readonly parameter: (node: ts.ParameterDeclaration, env: Env, flow: Flow) => boolean;
};

// value: what a call hands on: its arguments, the bindings they are read in, and the bindings the called function
// was made in.
export type Call = {
    readonly args: readonly ts.Expression[];
    readonly base: Env;
    readonly env: Env;
};

export type Flow = {
    readonly busy: Set<ts.Node>;
    readonly judge: Judge;
    readonly kept: WeakMap<Env, Map<ts.Node, boolean>>;
    readonly origin: Origin;
};

export const none: Env = new Map();

// invariant: a node judged again in the same bindings answers as it first did, and a node met again while it is being
// judged (a recursion) is taken as allowed, its every other path judged all the same.
export function guarded(node: ts.Node, flow: Flow, env: Env, judge: () => boolean): boolean {
    if (flow.busy.has(node)) {
        return true;
    }
    const known = flow.kept.get(env) ?? new Map<ts.Node, boolean>();
    flow.kept.set(env, known);
    const kept = known.get(node);
    if (kept !== undefined) {
        return kept;
    }
    flow.busy.add(node);
    try {
        const verdict = judge();
        known.set(node, verdict);
        return verdict;
    } finally {
        flow.busy.delete(node);
    }
}

export function stripped(node: ts.Expression): ts.Expression {
    let at = node;
    while (
        ts.isParenthesizedExpression(at) ||
        ts.isAsExpression(at) ||
        ts.isSatisfiesExpression(at) ||
        ts.isNonNullExpression(at) ||
        ts.isTypeAssertionExpression(at) ||
        ts.isAwaitExpression(at)
    ) {
        at = at.expression;
    }
    return at;
}

export function isLiteralFunction(node: ts.Node): node is ts.ArrowFunction | ts.FunctionExpression {
    return ts.isArrowFunction(node) || ts.isFunctionExpression(node);
}

// value: the expressions a function hands back: its body when it is one, else every `return` of its own.
export function returned(fn: ts.FunctionLikeDeclaration): readonly ts.Expression[] {
    const { body } = fn;
    if (body === undefined) {
        return [];
    }
    if (!ts.isBlock(body)) {
        return [body];
    }
    const found: ts.Expression[] = [];
    const visit = (node: ts.Node): void => {
        if (ts.isFunctionLike(node)) {
            return;
        }
        if (ts.isReturnStatement(node) && node.expression !== undefined) {
            found.push(node.expression);
        }
        ts.forEachChild(node, visit);
    };
    ts.forEachChild(body, visit);
    return found;
}

function waitOf(at: ts.Node): ts.Expression | undefined {
    if (ts.isAwaitExpression(at)) {
        return at.expression;
    }
    if (
        ts.isCallExpression(at) &&
        ts.isPropertyAccessExpression(at.expression) &&
        at.expression.name.text === 'then'
    ) {
        return at.expression.expression;
    }
    return ts.isForOfStatement(at) && at.awaitModifier !== undefined ? at.expression : undefined;
}

// value: what a node waits on: the operand of each `await`, the promise of each `.then(...)`, and what a
// `for await` iterates, wherever they stand inside it.
export function waitsIn(node: ts.Node): readonly ts.Expression[] {
    const found: ts.Expression[] = [];
    const visit = (at: ts.Node): void => {
        const wait = waitOf(at);
        if (wait !== undefined) {
            found.push(wait);
        }
        ts.forEachChild(at, visit);
    };
    ts.forEachChild(node, visit);
    return found;
}

// value: the methods that put what they are handed into the array, map or set they are called on.
const filling = new Set(['add', 'fill', 'push', 'set', 'splice', 'unshift']);

function assigning(node: ts.Node): node is ts.BinaryExpression {
    return (
        ts.isBinaryExpression(node) &&
        node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
        node.operatorToken.kind <= ts.SyntaxKind.LastAssignment
    );
}

function filled(
    node: ts.Node,
): node is ts.CallExpression & { expression: ts.PropertyAccessExpression } {
    return (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        filling.has(node.expression.name.text)
    );
}

function namesIn(node: ts.Node): readonly ts.Identifier[] {
    if (ts.isIdentifier(node)) {
        return [node];
    }
    const found: ts.Identifier[] = [];
    ts.forEachChild(node, (child) => {
        if (!(ts.isPropertyAssignment(node) && child === node.name)) {
            found.push(...namesIn(child));
        }
    });
    return found;
}

function unspread(node: ts.Expression): ts.Expression {
    return ts.isSpreadElement(node) ? node.expression : node;
}

// value: what a node puts into the names it changes: the value of an assignment, for every name its target says, and
// what a filling method is handed, for the name it is called on.
function putInto(node: ts.Node): readonly (readonly [ts.Identifier, ts.Expression])[] {
    if (assigning(node)) {
        return namesIn(node.left).map((name) => [name, node.right] as const);
    }
    const holder = filled(node) ? node.expression.expression : undefined;
    return holder !== undefined && ts.isIdentifier(holder) && filled(node)
        ? node.arguments.map((each) => [holder, unspread(each)] as const)
        : [];
}

const assigned = new WeakMap<ts.SourceFile, Map<ts.VariableDeclaration, ts.Expression[]>>();

// value: every value a module puts into each of its variables after their declaration.
export function assignmentsOf(
    source: ts.SourceFile,
): ReadonlyMap<ts.VariableDeclaration, readonly ts.Expression[]> {
    const kept = assigned.get(source);
    if (kept !== undefined) {
        return kept;
    }
    const found = new Map<ts.VariableDeclaration, ts.Expression[]>();
    const visit = (node: ts.Node): void => {
        for (const [name, value] of putInto(node)) {
            const binding = bindingOf(name);
            if (binding?.kind === 'variable') {
                found.set(binding.node, [...(found.get(binding.node) ?? []), value]);
            }
        }
        ts.forEachChild(node, visit);
    };
    ts.forEachChild(source, visit);
    assigned.set(source, found);
    return found;
}

function thisRooted(node: ts.Expression): boolean {
    let at = node;
    while (ts.isPropertyAccessExpression(at) || ts.isElementAccessExpression(at)) {
        at = at.expression;
    }
    return at.kind === ts.SyntaxKind.ThisKeyword;
}

// value: what a class puts into its own instance: the value of every assignment to a member of `this`, and what a
// filling method of a member of `this` is handed.
export function putIntoThis(cls: ts.ClassDeclaration): readonly ts.Expression[] {
    const found: ts.Expression[] = [];
    const visit = (node: ts.Node): void => {
        if (assigning(node) && thisRooted(node.left)) {
            found.push(node.right);
        }
        if (filled(node) && thisRooted(node.expression.expression)) {
            found.push(...node.arguments.map(unspread));
        }
        ts.forEachChild(node, visit);
    };
    ts.forEachChild(cls, visit);
    return found;
}

// value: whether `this` stands inside a class's own member, not in a function of its own.
export function inClass(node: ts.Node): boolean {
    for (let up = node.parent; !ts.isSourceFile(up); up = up.parent) {
        if (ts.isClassLike(up)) {
            return true;
        }
        if (ts.isFunctionDeclaration(up) || ts.isFunctionExpression(up)) {
            return false;
        }
    }
    return false;
}

// value: the call a function literal is handed to straight, as an argument.
export function handedTo(
    fn: ts.SignatureDeclaration,
): ts.CallExpression | ts.NewExpression | undefined {
    if (!isLiteralFunction(fn)) {
        return undefined;
    }
    let up: ts.Node = fn.parent;
    while (ts.isParenthesizedExpression(up)) {
        up = up.parent;
    }
    const call = ts.isCallExpression(up) || ts.isNewExpression(up) ? up : undefined;
    return call?.arguments?.some((each) => stripped(each) === fn) === true ? call : undefined;
}

// value: the function a binding names: a declared one, or the literal a constant holds.
export function literalOf(binding: Binding): ts.FunctionLikeDeclaration | undefined {
    if (binding.kind === 'function') {
        return binding.node;
    }
    if (
        binding.kind !== 'variable' ||
        binding.node.initializer === undefined ||
        !constant(binding.node)
    ) {
        return undefined;
    }
    const at = stripped(binding.node.initializer);
    return isLiteralFunction(at) ? at : undefined;
}

export function keyOf(member: ts.ObjectLiteralElementLike): string | undefined {
    const { name } = member;
    return name !== undefined && (ts.isIdentifier(name) || ts.isStringLiteral(name))
        ? name.text
        : undefined;
}

export function everyAllowed(args: readonly ts.Expression[], env: Env, flow: Flow): boolean {
    return args.every((each) => flow.judge.allowed(unspread(each), env, flow));
}
