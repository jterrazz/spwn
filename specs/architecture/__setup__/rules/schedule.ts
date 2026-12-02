import ts from 'typescript';

import { factsOf } from '../graph.ts';
import type { Facts } from '../graph.ts';
import { isScript, within } from '../place.ts';
import type { Rule } from '../rule.ts';
import { lineOf, loading, nodesOf, productFiles, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';
import { doorFace } from './doors.ts';

// value: the folder of the system brick's real adapter, and the file of its real kernel.
const adapterFolder = doorFace.slice(0, doorFace.lastIndexOf('/'));
export const kernelFace = `${adapterFolder}/kernel.ts`;

// value: what a simulated test composes today: the system over a kernel, and the engine over a system.
export const simulated = ['core/engine/system/composition.ts', 'app/engine/engine.ts'];

// value: every file a file reaches by a value it imports, itself included; a type is erased and reaches nothing.
function reach(tree: Tree, from: readonly string[]): ReadonlySet<string> {
    const seen = new Set(from.filter((file) => tree.files.read(file) !== undefined));
    const next = [...seen];
    for (let file = next.pop(); file !== undefined; file = next.pop()) {
        for (const edge of factsOf(tree, file).edges) {
            const { target } = edge;
            if (edge.kind !== 'type' && target.kind === 'local' && !seen.has(target.path)) {
                seen.add(target.path);
                if (isScript(target.path)) {
                    next.push(target.path);
                }
            }
        }
    }
    return seen;
}

// value: the real adapter of the system brick: the face that loads the door, and the real kernel with every file of
// the adapter's folder it reaches.
function adapter(tree: Tree): ReadonlySet<string> {
    return new Set([
        doorFace,
        ...[...reach(tree, [kernelFace])].filter((file) => within(file, adapterFolder)),
    ]);
}

// value: the modules a file reaches the runtime's schedule through by a value: the streams of node, and `bun`, whose
// functions sleep, read, write and spawn as `Bun.*` does; a type of `bun` is erased and reaches nothing.
const streamModules = /^(?:node:)?(?:readline|stream)(?:\/.*)?$|^bun$/u;

const scheduled = new Set([
    'Bun.file',
    'Bun.stdin',
    'Bun.write',
    'FinalizationRegistry',
    'ReadableStream',
    'TransformStream',
    'WeakRef',
    'WritableStream',
]);

const ownSchedule =
    "the runtime's own schedule orders nothing the product does: a module is loaded by an import the graph reads, a stream and a file of Bun are read by the system brick's real kernel alone, and nothing waits on the collector";

// value: whether a load of a module is the face of the door's own: the file it carries, awaited as the face loads.
function carried(file: string, node: ts.CallExpression): boolean {
    return file === doorFace && loading(node) && ts.isAwaitExpression(node.parent);
}

function loads(tree: Tree, file: string): readonly string[] {
    return nodesOf(sourceOf(tree, file)).flatMap((node) =>
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword &&
        !carried(file, node)
            ? [`${file}: line ${String(lineOf(node))} says import(): ${ownSchedule}`]
            : [],
    );
}

function streamed(file: string, facts: Facts): readonly string[] {
    const imported = facts.edges
        .filter((edge) => edge.kind !== 'type' && streamModules.test(edge.specifier))
        .map((edge) => `${file}: imports ${edge.specifier}: ${ownSchedule}`);
    const said = facts.globals
        .filter((global) => scheduled.has(global))
        .map((global) => `${file}: says ${global}: ${ownSchedule}`);
    return [...imported, ...said];
}

// invariant: no product file lets the runtime's own schedule order what it does: no `import()` but the door's file the
// face of the door awaits as it loads, and, outside the system brick's real kernel, no stream, no value of `bun`, no
// `Bun.file`, `Bun.stdin` or `Bun.write`, and no `WeakRef` or `FinalizationRegistry` (TEST-SYSTEM 3.5).
export const unscheduled: Rule = {
    check(tree) {
        const own = adapter(tree);
        return productFiles(tree).flatMap((file) => [
            ...loads(tree, file),
            ...(own.has(file) ? [] : streamed(file, factsOf(tree, file))),
        ]);
    },
    id: 'I-25',
    name: "nothing on the runtime's own schedule",
    protects:
        'a load, a stream or a collection settles in an order no seed chooses, so the product has none outside the real kernel, and a simulated world replays the same from its seed',
};

const worldModules =
    /^(?:node:)?(?:child_process|dgram|fs|fs\/promises|http|http2|https|net|os|perf_hooks|process|timers|timers\/promises|tls|worker_threads)$|^bun(?::ffi|:sqlite)?$/u;

const chance = new Set([
    'generateKey',
    'generateKeyPair',
    'generateKeyPairSync',
    'generateKeySync',
    'getRandomValues',
    'randomBytes',
    'randomFill',
    'randomFillSync',
    'randomInt',
    'randomUUID',
    'subtle',
    'webcrypto',
]);

const timed = new Set([
    'Date',
    'Math.random',
    'WebSocket',
    'Worker',
    'clearImmediate',
    'clearInterval',
    'clearTimeout',
    'crypto',
    'fetch',
    'navigator',
    'performance',
    'setImmediate',
    'setInterval',
    'setTimeout',
]);

const kernelled =
    'what a simulated world composes reaches time, chance, the process and the system through the kernel it is handed alone';

function worldly(global: string): boolean {
    return timed.has(global) || /^(?:Bun|process|globalThis|module)\b/u.test(global);
}

function real(file: string, facts: Facts): readonly string[] {
    const imported = facts.edges
        .filter((edge) => edge.kind !== 'type' && worldModules.test(edge.specifier))
        .map((edge) => `${file}: imports ${edge.specifier}: ${kernelled}`);
    const drawn = [...facts.calls, ...facts.held, ...facts.members]
        .filter((used) => /^(?:node:)?crypto$/u.test(used.module) && chance.has(used.name))
        .map((used) => `${file}: says ${used.name} of ${used.module}: ${kernelled}`);
    const said = facts.globals
        .filter(worldly)
        .map((global) => `${file}: says ${global}: ${kernelled}`);
    return [...new Set([...imported, ...drawn]), ...said];
}

// invariant: every file a simulated test composes, the system over a kernel and the engine over a system, at any
// depth, reaches no real timer, clock, chance, process, socket, file or program but through the kernel: the system
// brick's real adapter, the real kernel's own files, is the one place that does (TEST-SYSTEM 3.5).
export const kernelOnly: Rule = {
    check(tree) {
        const own = adapter(tree);
        const product = new Set(productFiles(tree));
        return [...reach(tree, simulated)]
            .filter((file) => product.has(file) && !own.has(file))
            .flatMap((file) => real(file, factsOf(tree, file)));
    },
    id: 'I-26',
    name: 'a simulated world reaches the system through its kernel',
    protects:
        "what a simulated test composes reads no real clock, chance or system, so the emulated kernel answers every call it makes and a seed decides its schedule; the real kernel's adapter is the one place that reaches them",
};
