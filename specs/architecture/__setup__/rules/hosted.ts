import ts from 'typescript';

import { literal } from '../member.ts';
import { emulatorFolder, isScript, marker, proof, walk, zoneScripts } from '../place.ts';
import type { Rule } from '../rule.ts';
import { importsOf, lineOf, nodesOf, shadowed, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';
import { emulatorName } from './emulator.ts';
import { reach } from './schedule.ts';

// value: the host's own timers, and its I/O by a global, which a proof that drives an emulated machine never awaits
// bare.
const timers = new Set(['setInterval', 'setTimeout']);
const globalIo = new Set(['fetch']);
const bunMembers = new Set(['file', 'sleep', 'write']);

const filesModules = new Set(['fs', 'node:fs']);
const promisedModules = new Set(['fs/promises', 'node:fs/promises']);

const why =
    "a proof that composes an emulated machine awaits the machine alone: the machine's time jumps once the job queue drains, so host I/O and a host timer go through machine.hosted, which refuses a jump while they are in flight";

// value: every proof file of the tree: the zones' and the emulator's, and the proofs of the root.
function proofs(tree: Tree): readonly string[] {
    return [
        ...zoneScripts(tree),
        ...walk(tree, marker, isScript),
        ...walk(tree, emulatorFolder, isScript),
    ].filter((file) => proof(tree, file));
}

// value: whether a proof file composes an emulated machine itself: it imports `createMachine` of the emulator.
function composes(tree: Tree, file: string): boolean {
    return importsOf(sourceOf(tree, file)).get('createMachine') === emulatorName;
}

// value: whether a node stands inside what a call of `.hosted(...)` is handed.
function hosted(node: ts.Node): boolean {
    for (let up = node.parent; !ts.isSourceFile(up); up = up.parent) {
        if (
            ts.isCallExpression(up) &&
            ts.isPropertyAccessExpression(up.expression) &&
            up.expression.name.text === 'hosted' &&
            up.arguments.some((argument) => argument.pos <= node.pos && node.end <= argument.end)
        ) {
            return true;
        }
    }
    return false;
}

interface FilesNames {
    readonly waiting: Set<string>;
    readonly whole: Set<string>;
}

// value: the names one import binds the host's files by: the module whole, and each member that waits; for
// `node:fs/promises`, every name waits.
function wholeOf(clause: ts.ImportClause): readonly string[] {
    const bound = clause.namedBindings;
    return [
        ...(clause.name === undefined ? [] : [clause.name.text]),
        ...(bound !== undefined && ts.isNamespaceImport(bound) ? [bound.name.text] : []),
    ];
}

function membersOf(clause: ts.ImportClause): readonly ts.ImportSpecifier[] {
    const bound = clause.namedBindings;
    return bound !== undefined && ts.isNamedImports(bound) ? bound.elements : [];
}

function boundBy(statement: ts.ImportDeclaration, names: FilesNames): void {
    const module = literal(statement.moduleSpecifier) ?? '';
    const clause = statement.importClause;
    const promised = promisedModules.has(module);
    if (clause === undefined || !(filesModules.has(module) || promised)) {
        return;
    }
    for (const name of wholeOf(clause)) {
        (promised ? names.waiting : names.whole).add(name);
    }
    for (const element of membersOf(clause)) {
        if (promised || !(element.propertyName ?? element.name).text.endsWith('Sync')) {
            names.waiting.add(element.name.text);
        }
    }
}

function filesNames(source: ts.SourceFile): FilesNames {
    const names: FilesNames = { waiting: new Set(), whole: new Set() };
    for (const statement of source.statements.filter(ts.isImportDeclaration)) {
        boundBy(statement, names);
    }
    return names;
}

// value: the member an identifier is read by, `b` of `a.b`; empty when it is read alone.
function memberOf(node: ts.Identifier): string {
    const up = node.parent;
    return ts.isPropertyAccessExpression(up) && up.expression === node ? up.name.text : '';
}

// value: whether an identifier is a name of a value where it stands: no member name, no import, not shadowed.
function standing(node: ts.Node): node is ts.Identifier {
    if (!ts.isIdentifier(node) || shadowed(node) || ts.isImportSpecifier(node.parent)) {
        return false;
    }
    return !(ts.isPropertyAccessExpression(node.parent) && node.parent.name === node);
}

// value: what a node of a proof says of the host that waits: a timer, a global of I/O, `Bun.file`, `Bun.sleep` or
// `Bun.write`, a member of `node:fs` that waits, or a name of `node:fs/promises`; empty for anything else.
function said(node: ts.Node, files: FilesNames): string {
    if (!standing(node)) {
        return '';
    }
    const member = memberOf(node);
    if (timers.has(node.text) || globalIo.has(node.text) || files.waiting.has(node.text)) {
        return node.text;
    }
    if (node.text === 'Bun' && bunMembers.has(member)) {
        return `Bun.${member}`;
    }
    const waits = member !== '' && !member.endsWith('Sync');
    return files.whole.has(node.text) && waits ? `${node.text}.${member}` : '';
}

function judgedFile(tree: Tree, file: string): readonly string[] {
    const source = sourceOf(tree, file);
    const files = filesNames(source);
    return nodesOf(source).flatMap((node) => {
        const what = said(node, files);
        return what === '' || hosted(node)
            ? []
            : [`${file}: line ${String(lineOf(node))} says ${what}: ${why}`];
    });
}

// invariant: a proof file that composes an emulated machine, itself or through a proof file it imports by value,
// awaits nothing of the host bare: no `setTimeout`, `setInterval`, `Bun.sleep`, `fetch`, `Bun.file`, `Bun.write`, no
// member of `node:fs` that waits and nothing of `node:fs/promises`, unless it stands inside what `machine.hosted(...)`
// is handed (PLAN-TS amendments 53 and 59 (b)). A member of `node:fs` that ends in `Sync` holds the job queue while it
// runs, so the machine's time cannot jump under it, and is no wait.
export const hostAwaited: Rule = {
    check(tree) {
        const all = proofs(tree);
        const composing = new Set(all.filter((file) => composes(tree, file)));
        return all
            .filter(
                (file) =>
                    composing.has(file) ||
                    [...reach(tree, [file])].some((each) => composing.has(each)),
            )
            .flatMap((file) => judgedFile(tree, file));
    },
    id: 'I-31',
    name: 'a proof that drives an emulated machine awaits the host only through machine.hosted',
    protects:
        "the emulated machine's time moves only once the proof waits on the machine alone, so a host timer or host I/O awaited bare would let it jump under the proof; the opt-in `machine.hosted` cannot be forgotten",
};
