import ts from 'typescript';

import { called, loadedModule, made } from './called.ts';
import {
    assignmentsOf,
    guarded,
    handedTo,
    inClass,
    isLiteralFunction,
    none,
    returned,
    stripped,
    waitsIn,
} from './forms.ts';
import type { Bound, Call, Env, Flow, Judge, Origin } from './forms.ts';
import { classAllowed, fieldAllowed } from './objects.ts';
import { bindingOf } from './scope.ts';
import type { Binding } from './scope.ts';

const plainKinds = new Set([
    ts.SyntaxKind.BigIntLiteral,
    ts.SyntaxKind.DeleteExpression,
    ts.SyntaxKind.FalseKeyword,
    ts.SyntaxKind.NoSubstitutionTemplateLiteral,
    ts.SyntaxKind.NullKeyword,
    ts.SyntaxKind.NumericLiteral,
    ts.SyntaxKind.PostfixUnaryExpression,
    ts.SyntaxKind.PrefixUnaryExpression,
    ts.SyntaxKind.RegularExpressionLiteral,
    ts.SyntaxKind.StringLiteral,
    ts.SyntaxKind.TemplateExpression,
    ts.SyntaxKind.TrueKeyword,
    ts.SyntaxKind.TypeOfExpression,
    ts.SyntaxKind.VoidExpression,
]);

const joining = new Set([
    ts.SyntaxKind.AmpersandAmpersandToken,
    ts.SyntaxKind.BarBarToken,
    ts.SyntaxKind.QuestionQuestionToken,
]);

// value: whether a function, as a value, hands only what the machine hands: everything it returns, and everything it
// waits on, followed with what its parameters were handed.
export function held(fn: ts.FunctionLikeDeclaration, env: Env, flow: Flow): boolean {
    return guarded(fn, flow, env, () =>
        [...returned(fn), ...(fn.body === undefined ? [] : waitsIn(fn.body))].every((each) =>
            allowed(each, env, flow),
        ),
    );
}

function variable(node: ts.VariableDeclaration, env: Env, flow: Flow): boolean {
    return guarded(node, flow, env, () => {
        const later = assignmentsOf(node.getSourceFile()).get(node) ?? [];
        const first = node.initializer === undefined ? [] : [node.initializer];
        return [...first, ...later].every((each) => allowed(each, env, flow));
    });
}

function boundAllowed(bound: Bound, flow: Flow): boolean {
    if ('all' in bound) {
        return bound.all.every((each) => allowed(each, bound.env, flow));
    }
    return bound.at === undefined || allowed(bound.at, bound.env, flow);
}

// value: whether a function handed straight to a call is handed the machine's: what the holder of a method holds,
// what a call that made the callee was handed (`each(...)(...)`), what a function of the proofs or of an allowed
// origin hands its own, and the call's other arguments. A plain function of the runtime, or `new` (an executor), is
// refused.
function handedOn(
    call: ts.CallExpression | ts.NewExpression,
    fn: ts.Node,
    env: Env,
    flow: Flow,
): boolean {
    const others = (call.arguments ?? []).filter((each) => stripped(each) !== fn);
    if (ts.isNewExpression(call) || !others.every((each) => allowed(each, env, flow))) {
        return false;
    }
    const callee = stripped(call.expression);
    if (ts.isPropertyAccessExpression(callee) || ts.isElementAccessExpression(callee)) {
        return allowed(callee.expression, env, flow);
    }
    if (ts.isCallExpression(callee)) {
        return callee.arguments.every((each) => allowed(each, env, flow));
    }
    const binding = ts.isIdentifier(callee) ? bindingOf(callee) : undefined;
    if (binding?.kind === 'import') {
        return flow.origin(binding.file, binding.module, binding.name) !== false;
    }
    return binding !== undefined && binding.kind !== 'opaque';
}

function importedName(name: ts.EntityName): Binding | undefined {
    let at = name;
    while (ts.isQualifiedName(at)) {
        ({ left: at } = at);
    }
    return bindingOf(at);
}

// value: whether a parameter is typed by a type an allowed origin exports.
function typedFrom(node: ts.ParameterDeclaration, flow: Flow): boolean {
    const { type } = node;
    const binding =
        type !== undefined && ts.isTypeReferenceNode(type)
            ? importedName(type.typeName)
            : undefined;
    return (
        binding?.kind === 'import' &&
        flow.origin(binding.file, binding.module, binding.name) === true
    );
}

// invariant: a parameter no call being followed handed anything is read from where its function stands: one of a
// function handed straight to a call is judged by what that call hands it (`handedOn`); one typed by a type an
// allowed origin exports is the machine's; one of a function read as a value (a named function, a member, a method) is
// taken as the machine's, since every call this rule cannot see into must hand the machine's whole.
function parameter(node: ts.ParameterDeclaration, env: Env, flow: Flow): boolean {
    const bound = env.get(node);
    if (bound !== undefined) {
        return guarded(node, flow, env, () => boundAllowed(bound, flow));
    }
    if (typedFrom(node, flow)) {
        return true;
    }
    const call = handedTo(node.parent);
    return call === undefined || handedOn(call, node.parent, env, flow);
}

function bindingAllowed(binding: Binding, env: Env, flow: Flow): boolean {
    switch (binding.kind) {
        case 'class': {
            return classAllowed(binding.node, { args: [], base: none, env }, flow);
        }
        case 'function': {
            return held(binding.node, env, flow);
        }
        case 'import': {
            const from = flow.origin(binding.file, binding.module, binding.name);
            return typeof from === 'boolean' ? from : bindingAllowed(from, none, flow);
        }
        case 'iterated':
        case 'value': {
            return allowed(binding.node, env, flow);
        }
        case 'opaque': {
            return false;
        }
        case 'parameter': {
            return parameter(binding.node, env, flow);
        }
        case 'variable': {
            return variable(binding.node, env, flow);
        }
    }
}

function nameAllowed(name: ts.Identifier, env: Env, flow: Flow): boolean {
    const binding = bindingOf(name);
    return binding === undefined ? name.text === 'undefined' : bindingAllowed(binding, env, flow);
}

function memberAllowed(member: ts.ObjectLiteralElementLike, env: Env, flow: Flow): boolean {
    if (ts.isPropertyAssignment(member)) {
        return allowed(member.initializer, env, flow);
    }
    if (ts.isShorthandPropertyAssignment(member)) {
        return nameAllowed(member.name, env, flow);
    }
    if (ts.isSpreadAssignment(member)) {
        return allowed(member.expression, env, flow);
    }
    return held(member, env, flow);
}

function joined(node: ts.BinaryExpression, env: Env, flow: Flow): boolean {
    const { kind } = node.operatorToken;
    if (joining.has(kind)) {
        return allowed(node.left, env, flow) && allowed(node.right, env, flow);
    }
    const handsRight = kind === ts.SyntaxKind.CommaToken || kind === ts.SyntaxKind.EqualsToken;
    return !handsRight || allowed(node.right, env, flow);
}

function shapedValue(at: ts.Expression, env: Env, flow: Flow): boolean {
    if (ts.isConditionalExpression(at)) {
        return allowed(at.whenTrue, env, flow) && allowed(at.whenFalse, env, flow);
    }
    if (ts.isBinaryExpression(at)) {
        return joined(at, env, flow);
    }
    if (ts.isArrayLiteralExpression(at)) {
        return at.elements.every((each) =>
            allowed(ts.isSpreadElement(each) ? each.expression : each, env, flow),
        );
    }
    if (ts.isObjectLiteralExpression(at)) {
        return at.properties.every((each) => memberAllowed(each, env, flow));
    }
    if (ts.isNewExpression(at)) {
        const call: Call = { args: at.arguments ?? [], base: env, env };
        return ts.isIdentifier(at.expression) && made(at.expression, call, flow);
    }
    if (at.kind === ts.SyntaxKind.ThisKeyword) {
        return inClass(at);
    }
    return isLiteralFunction(at) && held(at, env, flow);
}

function calledAllowed(at: ts.CallExpression, env: Env, flow: Flow): boolean {
    return at.expression.kind === ts.SyntaxKind.ImportKeyword
        ? loadedModule(at, flow)
        : guarded(at, flow, env, () => called(at, env, flow));
}

// invariant: a value is the machine's when it is followed back, through names, calls and what functions hand back,
// to what the origin allows (the machine, its kernel, `hosted(...)`), or to plain data; anything else (a global of the
// runtime, `new` of anything but a class judged or a global that shapes data, `import()` of what the origin does not
// allow whole, a caught error, `this` outside a class) is refused, so the list says what may be awaited, never what
// may not.
export function allowed(node: ts.Expression, env: Env, flow: Flow): boolean {
    const at = stripped(node);
    if (plainKinds.has(at.kind)) {
        return true;
    }
    if (ts.isIdentifier(at)) {
        return nameAllowed(at, env, flow);
    }
    if (ts.isPropertyAccessExpression(at)) {
        return fieldAllowed(at.expression, at.name.text, env, flow);
    }
    if (ts.isElementAccessExpression(at)) {
        return allowed(at.expression, env, flow);
    }
    if (ts.isCallExpression(at)) {
        return calledAllowed(at, env, flow);
    }
    if (ts.isTaggedTemplateExpression(at)) {
        return allowed(at.tag, env, flow);
    }
    return shapedValue(at, env, flow);
}

const judge: Judge = { allowed, bindingAllowed, classAllowed, held, memberAllowed, parameter };

// value: a fresh reading of a tree's values, its imports read by the origin it is handed.
export function flowOf(origin: Origin): Flow {
    return { busy: new Set(), judge, kept: new WeakMap(), origin };
}
