import ts from 'typescript';

import { literal } from '../member.ts';
import { kernel, proof, zoneScripts } from '../place.ts';
import { resolved } from '../resolve.ts';
import type { Rule } from '../rule.ts';
import { nodesOf, sourceOf, unwrapped } from '../syntax.ts';
import type { Tree } from '../tree.ts';
import { heldFolders } from './documents.ts';
import { valueUse } from './loaders.ts';

const folderOf = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf('/')));

// value: the names a file imports one export of a brick of the kernel by, and the names it imports the brick's
// module whole by, each with the file it comes from.
type Imported = {
    readonly from: ReadonlyMap<string, string>;
    readonly named: ReadonlySet<string>;
    readonly whole: ReadonlySet<string>;
};

// value: one export of a brick of the kernel: the brick's folder under the kernel, and the export's name.
type Export = { readonly brick: string; readonly name: string };

function importedFrom(tree: Tree, file: string, wanted: Export): Imported {
    const { brick, name } = wanted;
    const source = sourceOf(tree, file);
    const from = new Map<string, string>();
    const named = new Set<string>();
    const whole = new Set<string>();
    for (const statement of source.statements.filter(ts.isImportDeclaration)) {
        const target = resolved(tree, file, literal(statement.moduleSpecifier) ?? '');
        const bound = statement.importClause?.namedBindings;
        if (target.kind !== 'local' || bound === undefined) {
            continue;
        }
        const ofBrick = target.path.startsWith(`${kernel}/${brick}/`);
        if (ts.isNamespaceImport(bound)) {
            from.set(bound.name.text, target.path);
            if (ofBrick) {
                whole.add(bound.name.text);
            }
            continue;
        }
        for (const element of bound.elements) {
            from.set(element.name.text, target.path);
            if (ofBrick && (element.propertyName ?? element.name).text === name) {
                named.add(element.name.text);
            }
        }
    }
    return { from, named, whole };
}

// value: whether an expression or a name is the export a file imports, by the name it gives it or through the
// brick's module imported whole.
function isImported(given: ts.Node, imported: Imported, name: string): boolean {
    const node = ts.isExpression(given) ? unwrapped(given) : given;
    if (ts.isIdentifier(node)) {
        return imported.named.has(node.text);
    }
    const [left, right] = ts.isPropertyAccessExpression(node)
        ? [node.expression, node.name]
        : ts.isQualifiedName(node)
          ? [node.left, node.right]
          : [undefined, undefined];
    return (
        left !== undefined &&
        ts.isIdentifier(left) &&
        imported.whole.has(left.text) &&
        right.text === name
    );
}

// value: the description handed to a store's declaration, as `<file>.<name>`: a name, or the function called there
// that makes it, of the file that declares the store or of the module it imports it from; a file, not its folder,
// since two files of one folder may each declare the name.
function recordOf(file: string, imported: Imported, described: ts.Expression): string | undefined {
    const at = ts.isCallExpression(described) ? described.expression : described;
    if (!ts.isIdentifier(at)) {
        return undefined;
    }
    return `${imported.from.get(at.text) ?? file}.${at.text}`;
}

// value: the descriptions a store of the engine's memory is declared with, each as `<file>.<name>`: the third
// argument of a call to the record brick's `declare`, by a file of the product, with or without the fourth, what its
// keys are about.
function memoryRecords(tree: Tree): ReadonlySet<string> {
    const kept = new Set<string>();
    for (const file of zoneScripts(tree).filter((each) => !proof(tree, each))) {
        const source = sourceOf(tree, file);
        const imported = importedFrom(tree, file, { brick: 'record', name: 'declare' });
        for (const node of nodesOf(source)) {
            const described = ts.isCallExpression(node) ? node.arguments[2] : undefined;
            const record =
                ts.isCallExpression(node) &&
                [3, 4].includes(node.arguments.length) &&
                described !== undefined &&
                isImported(node.expression, imported, 'declare')
                    ? recordOf(file, imported, described)
                    : undefined;
            if (record !== undefined) {
                kept.add(record);
            }
        }
    }
    return kept;
}

// value: whether a node declares a record of the memory: a variable or a function of that name, in its file.
function declaresRecord(file: string, node: ts.Node, recorded: ReadonlySet<string>): boolean {
    const named =
        (ts.isVariableDeclaration(node) || ts.isFunctionDeclaration(node)) &&
        node.name !== undefined &&
        ts.isIdentifier(node.name)
            ? node.name.text
            : undefined;
    return named !== undefined && recorded.has(`${file}.${named}`);
}

// value: whether a node hands the schema's `Document` on under a name of its own: a value use of it, `const Made =
// Document`, or an export of it again, from the schema or of the name the file imports it by.
function handsOn(tree: Tree, file: string, node: ts.Node, imported: Imported): boolean {
    if (ts.isExportSpecifier(node)) {
        const declaration = node.parent.parent;
        const target =
            declaration.moduleSpecifier === undefined
                ? undefined
                : resolved(tree, file, literal(declaration.moduleSpecifier) ?? '');
        const exported = (node.propertyName ?? node.name).text;
        return target === undefined
            ? imported.named.has(exported)
            : target.kind === 'local' &&
                  target.path.startsWith(`${kernel}/schema/`) &&
                  exported === 'Document';
    }
    return (
        ts.isIdentifier(node) &&
        imported.named.has(node.text) &&
        valueUse(node) &&
        !ts.isNewExpression(node.parent) &&
        !ts.isExpressionWithTypeArguments(node.parent)
    );
}

// value: whether a file writes the type of a described document, the schema brick's `Document`, as a type, made by
// `new` or handed on under a name of its own, under whatever name the file imports it by, anywhere but in the
// declaration of a record of the memory.
function describes(tree: Tree, file: string, recorded: ReadonlySet<string>): boolean {
    const source = sourceOf(tree, file);
    const imported = importedFrom(tree, file, { brick: 'schema', name: 'Document' });
    const visit = (node: ts.Node): boolean => {
        if (declaresRecord(file, node, recorded)) {
            return false;
        }
        const written =
            (ts.isTypeReferenceNode(node) && isImported(node.typeName, imported, 'Document')) ||
            (ts.isNewExpression(node) && isImported(node.expression, imported, 'Document')) ||
            (ts.isExpressionWithTypeArguments(node) &&
                isImported(node.expression, imported, 'Document')) ||
            handsOn(tree, file, node, imported);
        return written || (ts.forEachChild(node, visit) ?? false);
    };
    return ts.forEachChild(source, visit) ?? false;
}

function heldDocuments(tree: Tree): readonly string[] {
    const recorded = memoryRecords(tree);
    return zoneScripts(tree).flatMap((file) =>
        proof(tree, file) ||
        file.startsWith(`${kernel}/schema/`) ||
        !describes(tree, file, recorded) ||
        heldFolders.includes(folderOf(file))
            ? []
            : [
                  `${file}: describes a document \`documents\` does not list: its properties are on no page of what is supported, and none is proved or pending`,
              ],
    );
}

// invariant: a document a person writes, described on the schema, is held by the gate: the folder that describes one
// is the folder of a document `documents` lists, so no description has properties that nothing proves and no line
// says wait. The one description it leaves is a record of the engine's memory, the very description a store of
// `record` is declared with, or the function named there that makes it: no person writes it, and the memory's tests
// prove it. Every other description in the same file, or of the same name in another file, is still held.
export const held: Rule = {
    check: heldDocuments,
    id: 'S-13',
    name: 'every described document is held to its proofs',
    protects:
        "a document a person writes, described on the schema, is listed in `documents`, so its properties are on the page of what is supported and each is proved or pending: a description the gate does not hold is a set of properties nothing proves. A record of the engine's memory is no such document: the engine writes it, through the store `record.declare` reads it with, and the memory's own proofs judge it",
};
