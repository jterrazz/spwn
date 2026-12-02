import ts from 'typescript';

import { everyAllowed, isLiteralFunction, keyOf, literalOf, none, stripped } from './forms.ts';
import type { Bound, Call, Env, Flow } from './forms.ts';
import { bindingOf, constant } from './scope.ts';
import type { Binding } from './scope.ts';

// value: the runtime's globals that make data of what they are handed and wait on nothing: what they hand back is
// the machine's when everything they are handed is; `expect` hands on what it judges.
const shaping = new Set([
    'Array',
    'ArrayBuffer',
    'BigInt',
    'Boolean',
    'Buffer',
    'DataView',
    'Error',
    'JSON',
    'Map',
    'Math',
    'Number',
    'Object',
    'Reflect',
    'RegExp',
    'Set',
    'String',
    'Symbol',
    'TextDecoder',
    'TextEncoder',
    'TypeError',
    'URL',
    'Uint8Array',
    'expect',
]);

// value: the host's own functions that run what they are handed later.
const deferring = new Set(['queueMicrotask', 'setImmediate', 'setInterval', 'setTimeout']);

const promiseJoins = new Set(['all', 'allSettled', 'any', 'race', 'resolve']);

export function shaped(name: ts.Identifier, call: Call, flow: Flow): boolean {
    return (
        bindingOf(name) === undefined &&
        shaping.has(name.text) &&
        everyAllowed(call.args, call.env, flow)
    );
}

function originBinding(binding: Binding | undefined, flow: Flow): Binding | boolean | undefined {
    return binding?.kind === 'import'
        ? flow.origin(binding.file, binding.module, binding.name)
        : binding;
}

// value: whether what a call hands on as functions waits on the machine alone; anything else it is handed is data.
function handed(call: Call, flow: Flow): boolean {
    return call.args.every((arg) => {
        const at = stripped(ts.isSpreadElement(arg) ? arg.expression : arg);
        if (isLiteralFunction(at)) {
            return flow.judge.held(at, call.env, flow);
        }
        if (!ts.isIdentifier(at)) {
            return true;
        }
        const binding = bindingOf(at);
        if (binding === undefined) {
            return !deferring.has(at.text);
        }
        return binding.kind !== 'function' || flow.judge.held(binding.node, call.env, flow);
    });
}

function bind(each: ts.ParameterDeclaration, index: number, call: Call, env: Env): Bound {
    const spread = call.args.findIndex((arg) => ts.isSpreadElement(arg));
    if (each.dotDotDotToken !== undefined || (spread !== -1 && spread <= index)) {
        const from = spread === -1 ? index : Math.min(index, spread);
        return { all: call.args.slice(from), env: call.env };
    }
    const arg = call.args[index];
    return arg === undefined ? { at: each.initializer, env } : { at: arg, env: call.env };
}

// value: a function called with what a call hands it, its parameters bound to the call's arguments.
export function invoke(fn: ts.FunctionLikeDeclaration, call: Call, flow: Flow): boolean {
    const env = new Map(call.base);
    for (const [index, each] of fn.parameters.entries()) {
        env.set(each, bind(each, index, call, env));
    }
    return flow.judge.held(fn, env, flow);
}

// value: whether a method's holder is an instance of a class of the proofs, whose methods take their parameters as the
// machine's, so a call of one must hand the machine's whole.
function instanceOf(holder: ts.Expression, flow: Flow): boolean {
    if (holder.kind === ts.SyntaxKind.ThisKeyword) {
        return true;
    }
    const binding = ts.isIdentifier(holder) ? bindingOf(holder) : undefined;
    const value = binding?.kind === 'variable' ? binding.node.initializer : undefined;
    const at = value === undefined ? undefined : stripped(value);
    if (at === undefined || !ts.isNewExpression(at) || !ts.isIdentifier(at.expression)) {
        return false;
    }
    const maker = originBinding(bindingOf(at.expression), flow);
    return typeof maker === 'object' && maker.kind === 'class';
}

// value: whether `new` of a name makes the machine's: a global that shapes data, a class of the proofs judged with
// what it is handed, or a class the origin allows.
export function made(name: ts.Identifier, call: Call, flow: Flow): boolean {
    const binding = bindingOf(name);
    if (binding === undefined) {
        return shaped(name, call, flow);
    }
    const from = originBinding(binding, flow);
    if (typeof from === 'boolean') {
        return from && handed(call, flow);
    }
    return from?.kind === 'class' && flow.judge.classAllowed(from.node, call, flow);
}

// value: the object literal a constant name holds, here or exported by another proof file.
function objectOf(holder: ts.Expression, flow: Flow): ts.ObjectLiteralExpression | undefined {
    const binding = ts.isIdentifier(holder) ? originBinding(bindingOf(holder), flow) : undefined;
    if (typeof binding !== 'object' || binding.kind !== 'variable' || !constant(binding.node)) {
        return undefined;
    }
    const value =
        binding.node.initializer === undefined ? undefined : stripped(binding.node.initializer);
    return value !== undefined && ts.isObjectLiteralExpression(value) ? value : undefined;
}

function memberCalled(member: ts.ObjectLiteralElementLike, call: Call, flow: Flow): boolean {
    const value = ts.isPropertyAssignment(member) ? stripped(member.initializer) : undefined;
    if (value !== undefined && isLiteralFunction(value)) {
        return invoke(value, { ...call, base: none }, flow);
    }
    if (ts.isMethodDeclaration(member)) {
        return invoke(member, { ...call, base: none }, flow);
    }
    return flow.judge.memberAllowed(member, none, flow) && handed(call, flow);
}

// invariant: a call of a member of a constant object literal (a table of verbs) is followed into the member it names,
// or into every member when the key is computed, with what the call hands it.
function calledOn(callee: ts.Expression, call: Call, flow: Flow): boolean | undefined {
    if (!ts.isPropertyAccessExpression(callee) && !ts.isElementAccessExpression(callee)) {
        return undefined;
    }
    const table = objectOf(stripped(callee.expression), flow);
    if (table === undefined) {
        return undefined;
    }
    const key = ts.isPropertyAccessExpression(callee) ? callee.name.text : undefined;
    const members = table.properties.filter((each) => key === undefined || keyOf(each) === key);
    return members.length > 0 && members.every((each) => memberCalled(each, call, flow));
}

// invariant: a function a parameter was handed is called as what it was handed: a literal or a function a name holds
// is followed with what this call hands it; any other value, whose body this rule cannot see, must be handed the
// machine's whole.
function calledValue(value: ts.Expression, valueEnv: Env, call: Call, flow: Flow): boolean {
    const at = stripped(value);
    const binding = ts.isIdentifier(at) ? bindingOf(at) : undefined;
    const named = binding === undefined ? undefined : literalOf(binding);
    const fn = isLiteralFunction(at) ? at : named;
    if (fn !== undefined) {
        return invoke(fn, { ...call, base: valueEnv }, flow);
    }
    return flow.judge.allowed(at, valueEnv, flow) && everyAllowed(call.args, call.env, flow);
}

function calledImport(from: Binding | boolean, call: Call, flow: Flow): boolean {
    if (typeof from === 'boolean') {
        return from && handed(call, flow);
    }
    const fn = literalOf(from);
    return fn === undefined
        ? flow.judge.bindingAllowed(from, none, flow) && everyAllowed(call.args, call.env, flow)
        : invoke(fn, { ...call, base: none }, flow);
}

function calledBinding(binding: Binding, call: Call, flow: Flow): boolean {
    if (binding.kind === 'import') {
        return calledImport(flow.origin(binding.file, binding.module, binding.name), call, flow);
    }
    if (binding.kind === 'parameter') {
        const bound = call.env.get(binding.node);
        return bound !== undefined && 'at' in bound && bound.at !== undefined
            ? calledValue(bound.at, bound.env, call, flow)
            : flow.judge.parameter(binding.node, call.env, flow) &&
                  everyAllowed(call.args, call.env, flow);
    }
    const fn = literalOf(binding);
    if (fn !== undefined) {
        return invoke(fn, { ...call, base: call.env }, flow);
    }
    const value = binding.kind === 'variable' ? binding.node.initializer : undefined;
    const looked = value === undefined ? undefined : calledOn(stripped(value), call, flow);
    return (
        looked ??
        (flow.judge.bindingAllowed(binding, call.env, flow) &&
            everyAllowed(call.args, call.env, flow))
    );
}

function calledName(name: ts.Identifier, call: Call, flow: Flow): boolean {
    const binding = bindingOf(name);
    return binding === undefined ? shaped(name, call, flow) : calledBinding(binding, call, flow);
}

function calledMember(callee: ts.PropertyAccessExpression, call: Call, flow: Flow): boolean {
    const holder = stripped(callee.expression);
    const { allowed } = flow.judge;
    if (ts.isIdentifier(holder) && bindingOf(holder) === undefined) {
        return holder.text === 'Promise'
            ? promiseJoins.has(callee.name.text) && everyAllowed(call.args, call.env, flow)
            : shaped(holder, call, flow);
    }
    if (callee.name.text === 'hosted') {
        return allowed(holder, call.env, flow);
    }
    if (instanceOf(holder, flow)) {
        return allowed(holder, call.env, flow) && everyAllowed(call.args, call.env, flow);
    }
    return calledOn(callee, call, flow) ?? (allowed(holder, call.env, flow) && handed(call, flow));
}

// invariant: a call hands back the machine's when the function it calls is followed into, with what it is handed,
// and found to hand back and wait on the machine's alone: a function of the proofs, a member of a table, a method of
// what the machine hands (`machine.hosted(...)` whatever it is handed), a join of promises, or a global that shapes
// data. Anything else is refused.
export function called(node: ts.CallExpression, env: Env, flow: Flow): boolean {
    const callee = stripped(node.expression);
    const call: Call = { args: node.arguments, base: env, env };
    if (ts.isIdentifier(callee)) {
        return calledName(callee, call, flow);
    }
    if (isLiteralFunction(callee)) {
        return invoke(callee, call, flow);
    }
    if (ts.isPropertyAccessExpression(callee)) {
        return calledMember(callee, call, flow);
    }
    if (ts.isElementAccessExpression(callee) || ts.isCallExpression(callee)) {
        return (
            calledOn(callee, call, flow) ??
            (flow.judge.allowed(callee, env, flow) && handed(call, flow))
        );
    }
    return false;
}

// value: a module loaded by `import()`: allowed when its name is a literal whose namespace the origin allows whole.
export function loadedModule(node: ts.CallExpression, flow: Flow): boolean {
    const [named] = node.arguments;
    return (
        named !== undefined &&
        ts.isStringLiteralLike(named) &&
        flow.origin(node.getSourceFile().fileName, named.text, '*') === true
    );
}
