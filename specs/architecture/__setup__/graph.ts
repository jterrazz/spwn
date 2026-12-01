import { builtinModules } from 'node:module';
import ts from 'typescript';

import { exported, normal } from './members.ts';
import { coreFile, isScript, walk, zoneScripts } from './place.ts';
import type { Tree } from './tree.ts';

// value: where an import lands: a file of the tree, a module of the runtime, a library, or a subpath a member of the
// workspace does not export.
export type Target =
    | { readonly kind: 'builtin'; readonly name: string }
    | { readonly kind: 'library'; readonly name: string }
    | { readonly kind: 'local'; readonly path: string }
    | { readonly kind: 'unexported'; readonly member: string };

export type Edge = {
    readonly kind: 'dynamic' | 'export' | 'import' | 'require' | 'type';
    readonly specifier: string;
    readonly target: Target;
};

// value: what one file says of the world: its edges, the imports of a value the graph cannot read, the functions it
// calls by an imported name, and the globals of the runtime it reaches.
export type Facts = {
    readonly calls: readonly { readonly module: string; readonly name: string }[];
    readonly edges: readonly Edge[];
    readonly globals: readonly string[];
    readonly unread: readonly string[];
};

// value: the globals of the runtime a file reaches the world through, by value; the three objects among them are read
// with the member they are asked for.
const worldly = new Set([
    'Bun',
    'Date',
    'WebSocket',
    'Worker',
    'crypto',
    'fetch',
    'navigator',
    'performance',
    'process',
    'setImmediate',
    'setInterval',
    'setTimeout',
]);

const objects = new Set(['Bun', 'Math', 'process']);

const builtins = new Set(builtinModules);

function packageName(specifier: string): string {
    const parts = specifier.split('/');
    return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : (parts[0] ?? '');
}

function probed(tree: Tree, joined: string): string {
    const candidates = [
        joined,
        `${joined}.ts`,
        `${joined}.tsx`,
        `${joined}.d.ts`,
        `${joined}/index.ts`,
        `${joined}/index.tsx`,
    ];
    return candidates.find((candidate) => tree.files.read(candidate) !== undefined) ?? joined;
}

// invariant: an import is resolved as the bundler resolves it: a relative one by probing its file, a member of the
// workspace through its `exports` alone, and anything else is the runtime's or a library.
export function resolved(tree: Tree, file: string, specifier: string): Target {
    if (
        specifier.startsWith('node:') ||
        specifier.startsWith('bun:') ||
        specifier === 'bun' ||
        builtins.has(specifier)
    ) {
        return { kind: 'builtin', name: specifier };
    }
    if (specifier.startsWith('.') || specifier.startsWith('/')) {
        const folder = file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '';
        return { kind: 'local', path: probed(tree, normal(`${folder}/${specifier}`)) };
    }
    const name = packageName(specifier);
    const member = tree.members.find((candidate) => candidate.name === name);
    if (member === undefined) {
        return { kind: 'library', name };
    }
    const path = exported(member, `.${specifier.slice(name.length)}`);
    return path === undefined ? { kind: 'unexported', member: name } : { kind: 'local', path };
}

function literal(node: ts.Node | undefined): string | undefined {
    return node !== undefined &&
        (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
        ? node.text
        : undefined;
}

function inType(node: ts.Node): boolean {
    for (let up: ts.Node | undefined = node.parent; up !== undefined; up = up.parent) {
        if (ts.isTypeNode(up)) {
            return true;
        }
    }
    return false;
}

type Reading = {
    readonly bindings: Map<string, { readonly module: string; readonly name: string }>;
    readonly calls: { readonly module: string; readonly name: string }[];
    readonly globals: string[];
    readonly said: Said[];
    readonly source: ts.SourceFile;
    readonly unread: string[];
};

function bound(reading: Reading, declaration: ts.ImportDeclaration, module: string): void {
    const clause = declaration.importClause;
    if (clause?.name !== undefined) {
        reading.bindings.set(clause.name.text, { module, name: '*' });
    }
    const bindings = clause?.namedBindings;
    if (bindings !== undefined && ts.isNamespaceImport(bindings)) {
        reading.bindings.set(bindings.name.text, { module, name: '*' });
    }
    if (bindings !== undefined && ts.isNamedImports(bindings)) {
        for (const element of bindings.elements) {
            reading.bindings.set(element.name.text, {
                module,
                name: (element.propertyName ?? element.name).text,
            });
        }
    }
}

function named(node: ts.Node | undefined): string {
    return literal(node) ?? '';
}

type Said = { readonly kind: Edge['kind']; readonly specifier: string };

// value: the edge a declaration says: an import, a re-export, an `import = require`; none for any other node.
function declaredBy(node: ts.Node): Said | undefined {
    if (ts.isImportDeclaration(node)) {
        const typed = node.importClause?.phaseModifier === ts.SyntaxKind.TypeKeyword;
        return { kind: typed ? 'type' : 'import', specifier: named(node.moduleSpecifier) };
    }
    if (ts.isExportDeclaration(node) && node.moduleSpecifier !== undefined) {
        return {
            kind: node.isTypeOnly ? 'type' : 'export',
            specifier: named(node.moduleSpecifier),
        };
    }
    if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
        return { kind: 'require', specifier: named(node.moduleReference.expression) };
    }
    return undefined;
}

function declared(reading: Reading, node: ts.Node): boolean {
    const said = declaredBy(node);
    if (said !== undefined) {
        reading.said.push(said);
        if (ts.isImportDeclaration(node)) {
            bound(reading, node, said.specifier);
        }
        return true;
    }
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
        reading.said.push({ kind: 'type', specifier: named(node.argument.literal) });
    }
    return false;
}

function loader(callee: ts.Expression): Edge['kind'] | undefined {
    if (callee.kind === ts.SyntaxKind.ImportKeyword) {
        return 'dynamic';
    }
    return ts.isIdentifier(callee) && callee.text === 'require' ? 'require' : undefined;
}

function called(reading: Reading, node: ts.CallExpression): void {
    const callee = node.expression;
    const loads = loader(callee);
    if (loads !== undefined) {
        const specifier = literal(node.arguments[0]);
        if (specifier === undefined) {
            reading.unread.push(node.getText(reading.source));
        } else {
            reading.said.push({ kind: loads, specifier });
        }
        return;
    }
    const direct = ts.isIdentifier(callee) ? reading.bindings.get(callee.text) : undefined;
    if (direct !== undefined && direct.name !== '*') {
        reading.calls.push(direct);
    }
    if (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression)) {
        const space = reading.bindings.get(callee.expression.text);
        if (space?.name === '*') {
            reading.calls.push({ module: space.module, name: callee.name.text });
        }
    }
}

function reached(reading: Reading, node: ts.Identifier): void {
    const { parent } = node;
    if (Reflect.get(parent, 'name') === node || inType(node) || reading.bindings.has(node.text)) {
        return;
    }
    if (
        objects.has(node.text) &&
        ts.isPropertyAccessExpression(parent) &&
        parent.expression === node
    ) {
        reading.globals.push(`${node.text}.${parent.name.text}`);
    } else if (worldly.has(node.text)) {
        reading.globals.push(node.text);
    }
}

function visited(reading: Reading, node: ts.Node): void {
    if (declared(reading, node)) {
        return;
    }
    if (ts.isCallExpression(node)) {
        called(reading, node);
    }
    if (ts.isIdentifier(node)) {
        reached(reading, node);
    }
    ts.forEachChild(node, (child) => {
        visited(reading, child);
    });
}

const read = new WeakMap<Tree, Map<string, Facts>>();

// value: what a file says, read once per tree from its syntax, never from its text.
export function factsOf(tree: Tree, file: string): Facts {
    const known = read.get(tree) ?? new Map<string, Facts>();
    read.set(tree, known);
    const kept = known.get(file);
    if (kept !== undefined) {
        return kept;
    }
    const text = tree.files.read(file) ?? '';
    const source = ts.createSourceFile(
        file,
        text,
        ts.ScriptTarget.Latest,
        true,
        file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    const reading: Reading = {
        bindings: new Map(),
        calls: [],
        globals: [],
        said: [],
        source,
        unread: [],
    };
    visited(reading, source);
    const facts: Facts = {
        calls: reading.calls,
        edges: reading.said.map(({ kind, specifier }) => ({
            kind,
            specifier,
            target: resolved(tree, file, specifier),
        })),
        globals: reading.globals,
        unread: reading.unread,
    };
    known.set(file, facts);
    return facts;
}

// value: the files the graph reads, the zones' and the composed core, and the imports among them.
export function measured(tree: Tree): { readonly edges: number; readonly files: number } {
    const laws = tree.laws === '' ? [] : walk(tree, tree.laws, isScript);
    const files = [...zoneScripts(tree), ...laws, coreFile].filter(
        (file) => tree.files.read(file) !== undefined,
    );
    return {
        edges: files.reduce((sum, file) => sum + factsOf(tree, file).edges.length, 0),
        files: files.length,
    };
}
