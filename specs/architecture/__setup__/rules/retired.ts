import ts from 'typescript';

import { literal } from '../member.ts';
import { kernel, proof, zoneScripts } from '../place.ts';
import { resolved } from '../resolve.ts';
import type { Rule } from '../rule.ts';
import { loadedIn, nodesOf, sourceOf, unwrapped } from '../syntax.ts';
import type { Tree } from '../tree.ts';
import { keyOf, loads, makersOf } from './loaders.ts';

// value: the brick that gives the retired keys, and the one file of a folder that names an old shape.
const schema = `${kernel}/schema`;
const retiredFile = 'retired.ts';

function ofSchema(tree: Tree, file: string, specifier: string): boolean {
    const target = resolved(tree, file, specifier);
    return target.kind === 'local' && target.path.startsWith(`${schema}/`);
}

// value: the module a node reads, by every form a file can read one by: an import or an export from it, an import
// equal to a require, and a load in place by any loader K-01 knows; a module named by anything but its words, or
// loaded by any loader but `import()` and `require` by its name, is read as none.
function specifierOf(node: ts.Node, makers: ReadonlySet<string>): string | undefined {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
        return node.moduleSpecifier === undefined
            ? undefined
            : (literal(node.moduleSpecifier) ?? '');
    }
    if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
        return literal(node.moduleReference.expression) ?? '';
    }
    return ts.isCallExpression(node) && loads(node, makers) ? (loadedIn(node) ?? '') : undefined;
}

type Bound = { readonly called: readonly string[]; readonly through: readonly string[] };

// value: whether an expression is the schema loaded in place, `require(…)` or `import(…)`, awaited or not, or the
// default of it.
function schemaInPlace(tree: Tree, file: string, node: ts.Expression): boolean {
    let at = node;
    while (ts.isParenthesizedExpression(at) || ts.isAwaitExpression(at)) {
        at = at.expression;
    }
    if (
        (ts.isPropertyAccessExpression(at) && at.name.text === 'default') ||
        (ts.isElementAccessExpression(at) && literal(at.argumentExpression) === 'default')
    ) {
        return schemaInPlace(tree, file, at.expression);
    }
    return ofSchema(tree, file, loadedIn(at) ?? '');
}

function keyNamed(element: ts.BindingElement): string | undefined {
    const key = element.propertyName ?? element.name;
    return ts.isIdentifier(key) || ts.isStringLiteralLike(key) ? key.text : undefined;
}

// value: the name a node binds the schema loaded in place by, or sets to it after declaring it, and the names it takes
// the schema's `retired` out by, or its default.
function boundTo(name: ts.BindingName | ts.Expression): Bound {
    if (ts.isIdentifier(name)) {
        return { called: [], through: [name.text] };
    }
    if (!ts.isObjectBindingPattern(name)) {
        return { called: [], through: [] };
    }
    const named = (key: string): readonly string[] =>
        name.elements.flatMap((element) =>
            ts.isIdentifier(element.name) && keyNamed(element) === key ? [element.name.text] : [],
        );
    return { called: named('retired'), through: named('default') };
}

// value: the names a declaration, an assignment or an import equal to a require binds the schema by, when it loads it
// in place: the module whole or its default, or its `retired` taken out by its name, under any name.
function boundInPlace(tree: Tree, file: string, node: ts.Node): Bound {
    if (
        ts.isImportEqualsDeclaration(node) &&
        ts.isExternalModuleReference(node.moduleReference) &&
        ofSchema(tree, file, literal(node.moduleReference.expression) ?? '')
    ) {
        return { called: [], through: [node.name.text] };
    }
    if (
        ts.isBinaryExpression(node) &&
        node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        ts.isIdentifier(node.left) &&
        schemaInPlace(tree, file, node.right)
    ) {
        return boundTo(node.left);
    }
    if (
        !ts.isVariableDeclaration(node) ||
        node.initializer === undefined ||
        !schemaInPlace(tree, file, node.initializer)
    ) {
        return { called: [], through: [] };
    }
    return boundTo(node.name);
}

function specifiersOf(source: ts.SourceFile): readonly string[] {
    const makers = makersOf(source);
    const found = nodesOf(source).flatMap((node) => {
        const specifier = specifierOf(node, makers);
        return specifier === undefined ? [] : [specifier];
    });
    return [...new Set(found)];
}

function boundByImport(tree: Tree, file: string, node: ts.Node): Bound {
    const bound = ts.isImportDeclaration(node) ? node.importClause?.namedBindings : undefined;
    if (
        bound === undefined ||
        !ts.isImportDeclaration(node) ||
        !ofSchema(tree, file, literal(node.moduleSpecifier) ?? '')
    ) {
        return { called: [], through: [] };
    }
    if (ts.isNamespaceImport(bound)) {
        return { called: [], through: [bound.name.text] };
    }
    const called = bound.elements
        .filter(
            (element) =>
                !element.isTypeOnly && (element.propertyName ?? element.name).text === 'retired',
        )
        .map((element) => element.name.text);
    return { called, through: [] };
}

// value: the names a file calls the schema's `retired` by, under any name, and the names it reaches the schema
// through, by an import of its namespace, a require or an import in place.
function retiredNames(
    tree: Tree,
    file: string,
    source: ts.SourceFile,
): { readonly called: ReadonlySet<string>; readonly through: ReadonlySet<string> } {
    const found = nodesOf(source).flatMap((node) => [
        boundByImport(tree, file, node),
        boundInPlace(tree, file, node),
    ]);
    const through = new Set(found.flatMap((each) => each.through));
    const apart = nodesOf(source).flatMap((node) =>
        ts.isVariableDeclaration(node) &&
        node.initializer !== undefined &&
        ts.isIdentifier(node.initializer) &&
        through.has(node.initializer.text)
            ? boundTo(node.name).called
            : [],
    );
    return { called: new Set([...found.flatMap((each) => each.called), ...apart]), through };
}

function namesRetired(tree: Tree, file: string, source: ts.SourceFile): boolean {
    const { called, through } = retiredNames(tree, file, source);
    return nodesOf(source).some((node) => {
        if (!ts.isCallExpression(node)) {
            return false;
        }
        const callee = unwrapped(node.expression);
        return (
            (ts.isIdentifier(callee) && called.has(callee.text)) ||
            ((ts.isPropertyAccessExpression(callee) || ts.isElementAccessExpression(callee)) &&
                keyOf(callee) === 'retired' &&
                ((ts.isIdentifier(callee.expression) && through.has(callee.expression.text)) ||
                    schemaInPlace(tree, file, callee.expression)))
        );
    });
}

function judged(tree: Tree, file: string): readonly string[] {
    if (proof(tree, file) || file.startsWith(`${schema}/`)) {
        return [];
    }
    const source = sourceOf(tree, file);
    const isTheFile = file.endsWith(`/${retiredFile}`);
    if (!isTheFile) {
        return namesRetired(tree, file, source)
            ? [
                  `${file}: names a retired key: the keys a document no longer has are one list, in the \`${retiredFile}\` beside its description`,
              ]
            : [];
    }
    const imported = specifiersOf(source);
    return imported.length > 0 && imported.every((specifier) => ofSchema(tree, file, specifier))
        ? []
        : [
              `${file}: imports [${imported.join(' ')}]: the list of retired keys imports the schema alone, and reads nothing`,
          ];
}

// invariant: what is retired is kept apart from what lives: the schema's `retired` is called in a `retired.ts` and
// nowhere else, the brick that gives it and proofs excepted, and that file imports the schema alone, so it can read
// nothing.
export const retiredApart: Rule = {
    check: (tree) => zoneScripts(tree).flatMap((file) => judged(tree, file)),
    id: 'S-14',
    name: 'what is retired is kept apart',
    protects:
        'a key a document no longer has is the words of a refusal, said out of kindness: every one is in the `retired.ts` beside its description, which imports the schema alone, and no live description names an old shape',
};
