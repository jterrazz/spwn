import ts from 'typescript';

import { assignmentsOf, guarded, keyOf, putIntoThis, stripped } from './forms.ts';
import type { Bound, Call, Env, Flow } from './forms.ts';
import { bindingOf, constant } from './scope.ts';
import type { Binding } from './scope.ts';

function methods(cls: ts.ClassDeclaration): readonly ts.FunctionLikeDeclaration[] {
    return cls.members.filter(
        (member): member is ts.ClassElement & ts.FunctionLikeDeclaration =>
            ts.isMethodDeclaration(member) ||
            ts.isConstructorDeclaration(member) ||
            ts.isGetAccessorDeclaration(member) ||
            ts.isSetAccessorDeclaration(member),
    );
}

// invariant: an instance of a class of the proofs is the machine's when what its fields start as, what it puts into
// itself, and what each of its methods returns and waits on are, its constructor's parameters bound to what `new`
// hands it; `this` inside it stands for the instance so judged.
export function classAllowed(cls: ts.ClassDeclaration, call: Call, flow: Flow): boolean {
    const env = new Map<ts.ParameterDeclaration, Bound>();
    const maker = cls.members.find(ts.isConstructorDeclaration);
    for (const [index, each] of (maker?.parameters ?? []).entries()) {
        env.set(each, { at: call.args[index] ?? each.initializer, env: call.env });
    }
    const fields = cls.members.flatMap((member) =>
        ts.isPropertyDeclaration(member) && member.initializer !== undefined
            ? [member.initializer]
            : [],
    );
    const { allowed, held } = flow.judge;
    return guarded(
        cls,
        flow,
        env,
        () =>
            [...fields, ...putIntoThis(cls)].every((each) => allowed(each, env, flow)) &&
            methods(cls).every((member) => held(member, env, flow)),
    );
}

type Held = { readonly env: Env; readonly object: ts.ObjectLiteralExpression };

function boundLiteral(
    binding: Binding | undefined,
    env: Env,
): readonly [ts.Expression, Env] | undefined {
    if (binding?.kind === 'parameter') {
        const bound = env.get(binding.node);
        return bound !== undefined && 'at' in bound && bound.at !== undefined
            ? [bound.at, bound.env]
            : undefined;
    }
    const still =
        binding?.kind === 'variable' &&
        ts.isIdentifier(binding.node.name) &&
        constant(binding.node) &&
        !assignmentsOf(binding.node.getSourceFile()).has(binding.node);
    return still && binding.node.initializer !== undefined
        ? [binding.node.initializer, env]
        : undefined;
}

// value: the object literal an expression stands for, followed through constants no one changes and through what
// parameters were handed.
function literalHeld(node: ts.Expression, env: Env, depth = 0): Held | undefined {
    const at = stripped(node);
    if (ts.isObjectLiteralExpression(at)) {
        return { env, object: at };
    }
    const next = ts.isIdentifier(at) && depth < 16 ? boundLiteral(bindingOf(at), env) : undefined;
    return next === undefined ? undefined : literalHeld(next[0], next[1], depth + 1);
}

// invariant: a member read of an object literal is followed into that member alone, and into what its spreads hold;
// a member the literal does not hold is `undefined`. Of anything else, the whole holder is judged.
export function fieldAllowed(holder: ts.Expression, key: string, env: Env, flow: Flow): boolean {
    const found = literalHeld(holder, env);
    if (found === undefined) {
        return flow.judge.allowed(holder, env, flow);
    }
    return found.object.properties
        .filter((each) => ts.isSpreadAssignment(each) || keyOf(each) === key)
        .every((each) =>
            ts.isSpreadAssignment(each)
                ? fieldAllowed(each.expression, key, found.env, flow)
                : flow.judge.memberAllowed(each, found.env, flow),
        );
}
