import ts from 'typescript';

import { formOf, inType, metaNames } from '../globals.ts';
import { factsOf } from '../graph.ts';
import type { Facts } from '../graph.ts';
import { literal } from '../member.ts';
import { extensions, isScript, within } from '../place.ts';
import type { Rule } from '../rule.ts';
import {
    importsOf,
    lineOf,
    loading,
    nodesOf,
    productFiles,
    shadowed,
    sourceOf,
    systemModule,
} from '../syntax.ts';
import type { Tree } from '../tree.ts';
import { doorFace } from './doors.ts';

// value: the folder of the system brick's real adapter, and the file of its real kernel.
const adapterFolder = doorFace.slice(0, doorFace.lastIndexOf('/'));
export const kernelFace = `${adapterFolder}/kernel.ts`;

// value: what a simulated test composes today: the system over a kernel, and the engine over a system.
export const simulated = ['core/engine/system/composition.ts', 'app/engine/engine.ts'];

// value: every file a file reaches by a value it imports, itself included; a type is erased and reaches nothing.
export function reach(tree: Tree, from: readonly string[]): ReadonlySet<string> {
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
export function adapter(tree: Tree): ReadonlySet<string> {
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
// `Bun.file`, `Bun.stdin` or `Bun.write`, and no `WeakRef` or `FinalizationRegistry`.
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

// value: the modules of the runtime's own a simulated world may import, none of which reaches time or the system;
// `node:crypto` draws no chance but by the members `chance` names.
const pureModules = new Set(['node:crypto', 'node:path']);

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

// value: the globals of time, chance and the world; `Intl`'s formatters and `Temporal.Now` read the wall clock, and
// `Function` and `eval` run text no rule reads.
const timed = new Set([
    'Date',
    'Function',
    'Intl',
    'Math.random',
    'Temporal',
    'WebSocket',
    'Worker',
    'clearImmediate',
    'clearInterval',
    'clearTimeout',
    'crypto',
    'eval',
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
    return timed.has(global) || /^(?:Bun|process|global|globalThis|module|self)\b/u.test(global);
}

const waited =
    'an extension keeps no time, network or program of its own: declare a job with `every` and `why`, and reach the machine through the handle it is given';

// value: the globals of time an extension's own file may say: they make a date of the moment it is told.
const dated = new Set(['Date', 'Intl']);

// value: what an extension's own files reach that would run beside the engine's beat.
function besides(tree: Tree): readonly string[] {
    return extensions(tree)
        .flatMap((brick) => productFiles(tree).filter((file) => within(file, brick)))
        .flatMap((file) =>
            factsOf(tree, file)
                .globals.filter((global) => worldly(global) && !dated.has(global))
                .map((global) => `${file}: says ${global}: ${waited}`),
        );
}

// value: whether an identifier names a value where it stands, neither a name it gives nor a type.
function referred(node: ts.Identifier): boolean {
    const named =
        !ts.isShorthandPropertyAssignment(node.parent) && Reflect.get(node.parent, 'name') === node;
    return !named && !inType(node) && !shadowed(node);
}

// value: the names a file holds `node:crypto` whole by, its namespace or its default.
function wholeCrypto(source: ts.SourceFile): ReadonlySet<string> {
    return new Set(
        source.statements.filter(ts.isImportDeclaration).flatMap((statement) => {
            const clause = statement.importClause;
            if (literal(statement.moduleSpecifier) !== 'node:crypto' || clause === undefined) {
                return [];
            }
            const space = clause.namedBindings;
            return [
                ...(clause.name === undefined ? [] : [clause.name.text]),
                ...(space !== undefined && ts.isNamespaceImport(space) ? [space.name.text] : []),
            ];
        }),
    );
}

// value: what a node reaches of the world that the graph's facts do not say: `import.meta` read but for a name of the
// module itself, `AbortSignal.timeout` and `AbortSignal` held whole, and `node:crypto` held whole and read but by a
// dotted name.
function meta(node: ts.MetaProperty): string {
    const up = node.parent;
    const name = ts.isPropertyAccessExpression(up) ? up.name.text : '';
    if (metaNames.has(name)) {
        return '';
    }
    return `says import.meta${name === '' ? formOf(node) : `.${name}`}`;
}

function signal(node: ts.Identifier, form: string): string {
    if (form.startsWith('.') && form !== '.timeout') {
        return '';
    }
    const checked =
        ts.isBinaryExpression(node.parent) &&
        node.parent.operatorToken.kind === ts.SyntaxKind.InstanceOfKeyword;
    return checked ? '' : `says AbortSignal${form}`;
}

function escaped(node: ts.Node, crypto: ReadonlySet<string>, own: ReadonlySet<string>): string {
    if (ts.isMetaProperty(node)) {
        return node.keywordToken === ts.SyntaxKind.ImportKeyword ? meta(node) : '';
    }
    if (!ts.isIdentifier(node) || !referred(node) || own.has(node.text)) {
        return '';
    }
    const form = formOf(node);
    if (crypto.has(node.text)) {
        return form.startsWith('.') ? '' : `reaches node:crypto${form}`;
    }
    return node.text === 'AbortSignal' ? signal(node, form) : '';
}

// value: what a file reaches of the world but through a kernel: each import, global and form a simulated world may not
// hold.
export function worldOf(tree: Tree, file: string): readonly string[] {
    const facts = factsOf(tree, file);
    const source = sourceOf(tree, file);
    const crypto = wholeCrypto(source);
    const own = new Set([...importsOf(source).keys()].filter((name) => !crypto.has(name)));
    const imported = facts.edges
        .filter(
            (edge) =>
                edge.kind !== 'type' &&
                systemModule(edge.specifier) &&
                !pureModules.has(edge.specifier),
        )
        .map((edge) => `${file}: imports ${edge.specifier}: ${kernelled}`);
    const formed = nodesOf(source).flatMap((node) => {
        const said = escaped(node, crypto, own);
        return said === '' ? [] : [`${file}: ${said}: ${kernelled}`];
    });
    const drawn = [...facts.calls, ...facts.held, ...facts.members]
        .filter((used) => /^(?:node:)?crypto$/u.test(used.module) && chance.has(used.name))
        .map((used) => `${file}: says ${used.name} of ${used.module}: ${kernelled}`);
    const said = facts.globals
        .filter(worldly)
        .map((global) => `${file}: says ${global}: ${kernelled}`);
    return [...new Set([...imported, ...drawn]), ...said, ...new Set(formed)];
}

// invariant: every file a simulated test composes, the system over a kernel and the engine over a system, at any
// depth, reaches no real timer, clock, chance, process, socket, file or program but through the kernel: the system
// brick's real adapter, the real kernel's own files, is the one place that does. Of the runtime's own modules it
// imports `node:path` and `node:crypto` alone, the second never held whole but by a dotted name; it says no global of
// time or the world (`Intl` and `Temporal` among them) nor `Function` or `eval`, nor reaches one through `globalThis`,
// `global` or `self`; and it says neither `AbortSignal.timeout` nor `import.meta` but for a name of the module itself.
// No file of an extension says such a global either, but `Date` and `Intl`: it works when the engine's beat calls it.
// The exemption is by file: a file of the adapter imported by a file it does not own is exempt all the same.
export const kernelOnly: Rule = {
    check(tree) {
        const own = adapter(tree);
        const product = new Set(productFiles(tree));
        return [
            ...[...reach(tree, simulated)]
                .filter((file) => product.has(file) && !own.has(file))
                .flatMap((file) => worldOf(tree, file)),
            ...besides(tree),
        ];
    },
    id: 'I-26',
    name: 'a simulated world reaches the system through its kernel',
    protects:
        "what a simulated test composes reads no real clock, chance or system, so the emulated kernel answers every call it makes and a seed decides its schedule; the real kernel's adapter is the one place that reaches them",
};
