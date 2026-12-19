import ts from 'typescript';

import type { Rule } from '../rule.ts';
import { lineOf, nodesOf, productFiles, shadowed, sourceOf, unwrapped } from '../syntax.ts';
import type { Tree } from '../tree.ts';
import { keyOf, loadsAny, makersOf, reachedInto, valueUse } from './loaders.ts';

// value: the one file that reads the environment, the engine's process adapter, and the variables it reads: the home,
// the kind of the terminal and the language a program run at the person's terminal is handed (plan amendment 112),
// and the terminal's PATH, which the doctor alone is handed to judge (plan amendment 121 (a)).
const environmentAdapter = 'core/engine/engine/internal/infrastructure/process/environment.ts';
const readable: ReadonlySet<string> = new Set(['HOME', 'LANG', 'PATH', 'TERM']);

// value: the globals the environment hangs from, the global object they hang from, and the two names of the module of
// the process.
const holders = ['Bun', 'process'];
const globalObjects = new Set(['global', 'globalThis', 'self']);
const processModules = new Set(['node:process', 'process']);

function fromProcess(statement: ts.Statement): statement is ts.ImportDeclaration {
    return (
        ts.isImportDeclaration(statement) &&
        ts.isStringLiteral(statement.moduleSpecifier) &&
        processModules.has(statement.moduleSpecifier.text)
    );
}

// value: a load in place of the module of the process, refused whole: what it binds is never followed.
function loadsProcess(node: ts.Node, makers: ReadonlySet<string>): boolean {
    return loadsAny(node, makers, processModules);
}

// value: the name an import equal to a require holds the module of the process by.
function requiredAs(node: ts.Node): string | undefined {
    if (
        ts.isImportEqualsDeclaration(node) &&
        ts.isExternalModuleReference(node.moduleReference) &&
        ts.isStringLiteralLike(node.moduleReference.expression) &&
        processModules.has(node.moduleReference.expression.text)
    ) {
        return node.name.text;
    }
    return undefined;
}

// value: the names an import binds the module of the process whole by: its default, under its own name or another,
// and its namespace.
function wholeAs(clause: ts.ImportClause | undefined): readonly string[] {
    const bound = clause?.namedBindings;
    const named =
        bound !== undefined && ts.isNamedImports(bound)
            ? bound.elements
                  .filter((element) => (element.propertyName ?? element.name).text === 'default')
                  .map((element) => element.name.text)
            : [];
    return [
        ...(clause?.name === undefined ? [] : [clause.name.text]),
        ...(bound !== undefined && ts.isNamespaceImport(bound) ? [bound.name.text] : []),
        ...named,
    ];
}

// value: every name the file holds the process by: the two globals, and the module of the process imported whole, by
// its namespace, by its default or by an import equal to a require, under any name.
function holdersOf(source: ts.SourceFile): ReadonlySet<string> {
    const names = new Set(holders);
    for (const statement of source.statements.filter(fromProcess)) {
        for (const name of wholeAs(statement.importClause)) {
            names.add(name);
        }
    }
    for (const node of nodesOf(source)) {
        const name = requiredAs(node);
        if (name !== undefined) {
            names.add(name);
        }
    }
    return names;
}

function takes(
    elements: ts.NodeArray<ts.ExportSpecifier | ts.ImportSpecifier>,
    keys: readonly string[],
): boolean {
    return elements.some((element) => keys.includes((element.propertyName ?? element.name).text));
}

// value: an import of the module of the process that takes `env` out of it by its name, under any name.
function importsEnv(node: ts.Node): boolean {
    if (!ts.isImportDeclaration(node) || !fromProcess(node)) {
        return false;
    }
    const bound = node.importClause?.namedBindings;
    return bound !== undefined && ts.isNamedImports(bound) && takes(bound.elements, ['env']);
}

// value: an export from the module of the process that hands its environment on: the module whole, under a name or
// not, by its default, or `env` by its name.
function exportsEnv(node: ts.Node): boolean {
    if (
        !ts.isExportDeclaration(node) ||
        node.moduleSpecifier === undefined ||
        !ts.isStringLiteral(node.moduleSpecifier) ||
        !processModules.has(node.moduleSpecifier.text)
    ) {
        return false;
    }
    const clause = node.exportClause;
    return (
        clause === undefined ||
        !ts.isNamedExports(clause) ||
        takes(clause.elements, ['default', 'env'])
    );
}

function holder(node: ts.Expression, names: ReadonlySet<string>): boolean {
    const at = unwrapped(node);
    if (ts.isIdentifier(at)) {
        return names.has(at.text) && !shadowed(at);
    }
    if (ts.isPropertyAccessExpression(at) || ts.isElementAccessExpression(at)) {
        const of = unwrapped(at.expression);
        return (
            holders.includes(keyOf(at) ?? '') &&
            ts.isIdentifier(of) &&
            globalObjects.has(of.text) &&
            !shadowed(of)
        );
    }
    return isImportMeta(at);
}

function isImportMeta(node: ts.Node): boolean {
    return (
        ts.isMetaProperty(node) &&
        node.keywordToken === ts.SyntaxKind.ImportKeyword &&
        node.name.text === 'meta'
    );
}

// value: the process, Bun, `import.meta` or the global object under any of its names, said as a value that is
// handed on or reached by a key no one can name: `const own = process`, `Reflect.get(process, 'env')`,
// `process[key]`, `globalThis[key]`, `const meta = import.meta`.
function escapes(node: ts.Node, names: ReadonlySet<string>): boolean {
    if (!ts.isExpression(node) || reachedInto(node)) {
        return false;
    }
    if (isImportMeta(node)) {
        return true;
    }
    if (ts.isIdentifier(node)) {
        return (
            valueUse(node) &&
            !shadowed(node) &&
            (globalObjects.has(node.text) || names.has(node.text))
        );
    }
    return (
        (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) &&
        holder(node, names)
    );
}

function namedEnv(name: ts.Node): boolean {
    return (ts.isIdentifier(name) || ts.isStringLiteralLike(name)) && name.text === 'env';
}

// value: the node that reads the environment, as a reader would point at it: `process.env`, `Bun.env`,
// `import.meta.env`, a key of the process named `env`, `env` taken out of the process by its name, or imported by it
// from the module of the process; a load of that module in place is a reading by itself.
function envKeyed(node: ts.Node, names: ReadonlySet<string>): boolean {
    return (
        (ts.isPropertyAccessExpression(node) &&
            namedEnv(node.name) &&
            holder(node.expression, names)) ||
        (ts.isElementAccessExpression(node) &&
            namedEnv(node.argumentExpression) &&
            holder(node.expression, names))
    );
}

type Held = { readonly makers: ReadonlySet<string>; readonly names: ReadonlySet<string> };

function takesEnvOut(node: ts.Node, names: ReadonlySet<string>): boolean {
    return (
        ts.isVariableDeclaration(node) &&
        node.initializer !== undefined &&
        ts.isObjectBindingPattern(node.name) &&
        holder(node.initializer, names) &&
        node.name.elements.some((element) => namedEnv(element.propertyName ?? element.name))
    );
}

// value: the process or Bun taken out of the global object by its name, under any name: `{ process: own } = globalThis`.
function takesProcessOut(node: ts.Node): boolean {
    if (
        !ts.isVariableDeclaration(node) ||
        node.initializer === undefined ||
        !ts.isObjectBindingPattern(node.name)
    ) {
        return false;
    }
    const from = unwrapped(node.initializer);
    return (
        ts.isIdentifier(from) &&
        globalObjects.has(from.text) &&
        !shadowed(from) &&
        node.name.elements.some((element) => {
            const key = element.propertyName ?? element.name;
            return (
                (ts.isIdentifier(key) || ts.isStringLiteralLike(key)) && holders.includes(key.text)
            );
        })
    );
}

function reading(node: ts.Node, held: Held): boolean {
    const { makers, names } = held;
    return (
        importsEnv(node) ||
        exportsEnv(node) ||
        loadsProcess(node, makers) ||
        envKeyed(node, names) ||
        escapes(node, names) ||
        takesEnvOut(node, names) ||
        takesProcessOut(node)
    );
}

// value: the words a reading is said by: the variable read after it, when it is read by its name, or the key no one
// can name it is reached by; a load in place is said by its call, a loader held by its name.
function said(node: ts.Node, held: Held): ts.Node {
    if (loadsProcess(node, held.makers)) {
        return node;
    }
    const { parent } = node;
    return (ts.isPropertyAccessExpression(parent) && parent.expression === node) ||
        (ts.isElementAccessExpression(parent) && parent.expression === node)
        ? parent
        : node;
}

function homeRead(node: ts.Node, held: Held): boolean {
    const whole = said(node, held);
    return (
        envKeyed(node, held.names) &&
        ts.isPropertyAccessExpression(whole) &&
        readable.has(whole.name.text)
    );
}

function readings(tree: Tree, file: string): readonly string[] {
    const source = sourceOf(tree, file);
    const held = { makers: makersOf(source), names: holdersOf(source) };
    return nodesOf(source).flatMap((node) => {
        if (!reading(node, held) || (file === environmentAdapter && homeRead(node, held))) {
            return [];
        }
        return [
            `${file}: line ${String(lineOf(node))} reads the environment, ${said(node, held).getText()}: only ${environmentAdapter} reads it, and the home, the terminal's kind, the language and the terminal's PATH alone; a unit declares its section of the configuration and is handed its values`,
        ];
    });
}

// invariant: how the program runs is read once, in one place: the engine's process adapter reads the home, and the
// terminal kind and language a program run at the terminal is handed, and no other variable, and no file of the product reads the environment by any of its names, the process's, Bun's or the
// bundle's, the module of the process imported whole, by its namespace, by its default, by an import equal to a
// require or for `env` alone, under any name, nor hands it on by an export of it whole, of its default or of `env`;
// no file, the adapter included, loads that module in place, or a module it does not name by its words, by `import()`,
// by `require` under any of its names or by a require made by `createRequire`, whatever it then does with it, nor holds
// a loader rather than calls it; no file hands the process, Bun or the global object on as a value, or reaches into
// one by a key no one can name; a proof hands a program the variables it runs with, so it is not judged.
export const environment: Rule = {
    check: (tree) => productFiles(tree).flatMap((file) => readings(tree, file)),
    id: 'K-01',
    name: 'only the adapter of the configuration reads the environment',
    protects:
        'how the program runs is read once, in one place, and each unit is handed its own section: no unit reads a variable of its own',
};
