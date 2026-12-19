import ts from 'typescript';

import { allowed, flowOf, held } from '../flow.ts';
import { isLiteralFunction, keyOf, literalOf, none, stripped, waitsIn } from '../forms.ts';
import type { Flow, Origin } from '../forms.ts';
import { inType } from '../globals.ts';
import {
    isScript,
    marker,
    proof,
    walk,
    walkEmulator,
    withinEmulator,
    zoneScripts,
} from '../place.ts';
import { resolved } from '../resolve.ts';
import type { Rule } from '../rule.ts';
import { bindingOf, constant, exportedBy } from '../scope.ts';
import type { Binding } from '../scope.ts';
import { importsOf, lineOf, nodesOf, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';
import { emulatorModule, emulatorName } from './emulator.ts';
import { adapter, kernelFace, reach, worldOf } from './schedule.ts';

const why =
    "a proof that composes an emulated machine awaits only what the machine, its kernel or machine.hosted hands it: the machine's time jumps once the job queue drains, so anything else it awaits may let the time move under it";

// value: every proof file of the tree: the zones' and the emulator's, and the proofs of the root.
function proofs(tree: Tree): readonly string[] {
    return [
        ...zoneScripts(tree),
        ...walk(tree, marker, isScript),
        ...walkEmulator(tree, isScript),
    ].filter((file) => proof(tree, file));
}

// value: whether a proof file composes an emulated machine itself: it imports `composeMachine` of the emulator.
function composes(tree: Tree, file: string): boolean {
    return importsOf(sourceOf(tree, file)).get('composeMachine') === emulatorName;
}

// value: the systems' services, by their name and, in the package's own specifications, by the path of their file.
const systemsName = '@spwn/test/systems';
const systemsFile = 'packages/test/double/src/services.ts';
// value: the builder of the specifications, whose chains a proof awaits.
const specificationFolder = 'packages/test/specification/';

// value: whether a file is a specification that composes an emulated machine: a `*.specification.ts` that imports a
// system's service, whose chains each compose one.
function specifies(tree: Tree, file: string): boolean {
    if (!file.endsWith('.specification.ts')) {
        return false;
    }
    return [...new Set(importsOf(sourceOf(tree, file)).values())].some((module) => {
        if (module === systemsName) {
            return true;
        }
        const target = resolved(tree, file, module);
        return target.kind === 'local' && target.path === systemsFile;
    });
}

// value: whether a node is handed as an argument to `<chain>.call(...)`.
function handedToCall(node: ts.Node): boolean {
    const holder = node.parent;
    return (
        ts.isCallExpression(holder) &&
        holder.arguments.some((argument) => argument === node) &&
        ts.isPropertyAccessExpression(holder.expression) &&
        holder.expression.name.text === 'call'
    );
}

// value: whether a node stands in the act of a chain: inside a function handed to `<chain>.call(...)`, or a named
// function handed to it, which the rule then judges by what it waits on.
function inAct(node: ts.Node): boolean {
    if ((ts.isIdentifier(node) || ts.isPropertyAccessExpression(node)) && handedToCall(node)) {
        return true;
    }
    for (let up = node.parent; !ts.isSourceFile(up); up = up.parent) {
        if ((ts.isArrowFunction(up) || ts.isFunctionExpression(up)) && handedToCall(up)) {
            return true;
        }
    }
    return false;
}

const pureness = new WeakMap<Tree, Map<string, boolean>>();

// value: whether a file of the product, and every file it reaches, reaches the world through a kernel alone, as rule
// I-26 reads it: what it hands back comes from the kernel it is handed, the files of the real kernel itself aside.
function pure(tree: Tree, file: string): boolean {
    const known = pureness.get(tree) ?? new Map<string, boolean>();
    pureness.set(tree, known);
    const kept = known.get(file);
    if (kept !== undefined) {
        return kept;
    }
    const own = adapter(tree);
    const verdict = [...reach(tree, [file])].every(
        (each) => !isScript(each) || own.has(each) || worldOf(tree, each).length === 0,
    );
    known.set(file, verdict);
    return verdict;
}

// value: the modules of the runtime whose every member answers at once with data, and the module of files, whose
// members that end in `Sync` do; none hands a wait.
const dataModules = new Set(['node:os', 'node:path', 'node:url', 'os', 'path', 'url']);
const filesModules = new Set(['fs', 'node:fs']);

// invariant: the allow-list of what an imported name may hand a proof that composes a machine: anything of the
// emulator (`@spwn/test/double` and its own sources), the system brick's real kernel (another kernel, which no machine's
// time waits on), a file of the product that reaches the world through a kernel alone (rule I-26's reading), the
// runtime's members that answer at once with data (`dataModules`, a `Sync` member of `node:fs`), and, from another
// proof file, the declaration it exports, followed. Any other module of the runtime, and any library, is refused.
function originOf(tree: Tree): Origin {
    return (file, module, name) => {
        const emulator = emulatorModule(module);
        const data = dataModules.has(module) || (filesModules.has(module) && name.endsWith('Sync'));
        return emulator || data || localOrigin(tree, file, module, name);
    };
}

function localOrigin(tree: Tree, file: string, module: string, name: string): Binding | boolean {
    const target = resolved(tree, file, module);
    if (target.kind !== 'local' || tree.files.read(target.path) === undefined) {
        return false;
    }
    const { path } = target;
    if (proof(tree, path)) {
        return name === '*' ? false : (exportedBy(sourceOf(tree, path), name) ?? false);
    }
    return (
        withinEmulator(path) ||
        path.startsWith(specificationFolder) ||
        path === kernelFace ||
        pure(tree, path)
    );
}

// value: whether a wait stands where a proof runs it: at the module's level, or inside functions each handed straight
// to a call (a test's body, a callback); a wait inside a named function is judged where that function is called.
function entered(node: ts.Node): boolean {
    for (let up = node.parent; !ts.isSourceFile(up); up = up.parent) {
        if (ts.isFunctionLike(up)) {
            let holder = up.parent;
            while (ts.isParenthesizedExpression(holder)) {
                holder = holder.parent;
            }
            const handedStraight =
                (ts.isArrowFunction(up) || ts.isFunctionExpression(up)) &&
                (ts.isCallExpression(holder) || ts.isNewExpression(holder)) &&
                holder.expression !== up;
            if (!handedStraight) {
                return false;
            }
        }
    }
    return true;
}

function functionOf(
    binding: Binding | undefined,
    flow: Flow,
): ts.FunctionLikeDeclaration | undefined {
    if (binding?.kind !== 'import') {
        return binding === undefined ? undefined : literalOf(binding);
    }
    const from = flow.origin(binding.file, binding.module, binding.name);
    return typeof from === 'boolean' ? undefined : functionOf(from, flow);
}

// value: the function a constant record holds under the member a property access names, when the record is a literal
// of the same file.
function memberOf(access: ts.PropertyAccessExpression): ts.FunctionLikeDeclaration | undefined {
    if (!ts.isIdentifier(access.expression)) {
        return undefined;
    }
    const binding = bindingOf(access.expression);
    if (
        binding?.kind !== 'variable' ||
        binding.node.initializer === undefined ||
        !constant(binding.node)
    ) {
        return undefined;
    }
    const record = stripped(binding.node.initializer);
    if (!ts.isObjectLiteralExpression(record)) {
        return undefined;
    }
    const member = record.properties.find((each) => keyOf(each) === access.name.text);
    if (member === undefined) {
        return undefined;
    }
    if (ts.isMethodDeclaration(member)) {
        return member;
    }
    if (!ts.isPropertyAssignment(member)) {
        return undefined;
    }
    const at = stripped(member.initializer);
    return isLiteralFunction(at) ? at : undefined;
}

// value: whether a name stands as a value handed on, not called: neither the callee of a call, a name a declaration
// gives, a member's name, a type, nor a name of an import or an export.
function handedOn(node: ts.Identifier): boolean {
    const up = node.parent;
    const callee = (ts.isCallExpression(up) || ts.isNewExpression(up)) && up.expression === node;
    const given = Reflect.get(up, 'name') === node && !ts.isShorthandPropertyAssignment(up);
    const listed = ts.isImportSpecifier(up) || ts.isExportSpecifier(up) || ts.isImportClause(up);
    return !callee && !given && !listed && !inType(node);
}

function said(file: string, node: ts.Node, what: string): string {
    return `${file}: line ${String(lineOf(node))} ${what}: ${why}`;
}

function judgedFile(
    tree: Tree,
    file: string,
    flow: Flow,
    where: (node: ts.Node) => boolean,
): readonly string[] {
    const source = sourceOf(tree, file);
    const waits = waitsIn(source)
        .filter((operand) => where(operand) && entered(operand) && !allowed(operand, none, flow))
        .map((operand) =>
            said(file, operand, `awaits ${operand.getText().replaceAll(/\s+/gu, ' ')}`),
        );
    const handed = nodesOf(source)
        .filter(
            (node): node is ts.Identifier => ts.isIdentifier(node) && handedOn(node) && where(node),
        )
        .filter((node) => {
            const fn = functionOf(bindingOf(node), flow);
            return fn !== undefined && !held(fn, none, flow);
        })
        .map((node) =>
            said(
                file,
                node,
                `hands on ${node.text}, which waits on what the machine does not hand`,
            ),
        );
    const members = nodesOf(source)
        .filter(
            (node): node is ts.PropertyAccessExpression =>
                ts.isPropertyAccessExpression(node) && handedToCall(node) && where(node),
        )
        .filter((node) => {
            const fn = memberOf(node);
            return fn !== undefined && !held(fn, none, flow);
        })
        .map((node) =>
            said(
                file,
                node,
                `hands on ${node.getText()}, which waits on what the machine does not hand`,
            ),
        );
    return [...waits, ...handed, ...members];
}

// invariant: a proof file that composes an emulated machine, itself or through a proof file it imports by value,
// awaits (`await`, `.then(...)`, `for await`) only what the machine hands it: every operand is followed back through
// local names, destructuring, calls of the proof's own functions (with what they were handed), what they return and
// what they await, to the emulator, the kernel, `machine.hosted(...)`, a file of the product that reaches the world
// through a kernel alone, or plain data; anything else is refused, a global of the runtime, a module of the runtime,
// `new`, and `import()` first (PLAN-TS amendments 53, 59 (b) and 63 (b)). A named function handed on as a value is
// judged as well, since whoever calls it awaits what it waits on, and so is a member of a literal record handed on as
// `<chain>.call(record.act)`. A proof that reaches a machine through a
// specification alone (`*.specification.ts` importing `@spwn/test/systems`) is judged inside the acts of its chains,
// `<chain>.call(...)`, where the machine runs: a chain itself, and the builder, may be awaited.
export const hostAwaited: Rule = {
    check(tree) {
        const all = proofs(tree);
        const composing = new Set(all.filter((file) => composes(tree, file)));
        const specifying = new Set(all.filter((file) => specifies(tree, file)));
        const flow = flowOf(originOf(tree));
        return all.flatMap((file) => {
            const reached = [...reach(tree, [file])];
            if (composing.has(file) || reached.some((each) => composing.has(each))) {
                return judgedFile(tree, file, flow, () => true);
            }
            return reached.some((each) => specifying.has(each))
                ? judgedFile(tree, file, flow, inAct)
                : [];
        });
    },
    id: 'I-31',
    name: 'a proof that drives an emulated machine awaits what the machine hands it alone',
    protects:
        "the emulated machine's time moves only once the proof waits on the machine alone, so anything else it awaited (a host timer, host I/O, a program of the host) would let it jump under the proof; the list says what may be awaited, never what may not, and the opt-in `machine.hosted` cannot be forgotten",
};
