import ts from 'typescript';

import { proof, zoneScripts } from '../place.ts';
import type { Rule } from '../rule.ts';
import { lineOf, nodesOf, rootOf, shadowed, sourceOf, unwrapped } from '../syntax.ts';
import type { Tree } from '../tree.ts';
import { keyOf } from './loaders.ts';

// value: the proofs the rules of the proofs read: every proof of the zones, the window's included.
export function judgedProofs(tree: Tree): readonly string[] {
    return zoneScripts(tree).filter((file) => proof(tree, file));
}

// value: what a crossing of a rule of the proofs is said by: its file, its line and its words.
export function at(file: string, node: ts.Node, words: string): string {
    return `${file}: line ${String(lineOf(node))} ${words}`;
}

const osModules = new Set(['node:os', 'os']);

// value: the proofs that read the real home because the real home is what they prove, and why each must; a line
// leaves when its proof no longer reads it.
export const watchingTheHome: Readonly<Record<string, string>> = {
    'app/engine/__tests__/grounded.test.ts':
        "it reads the account's home from the system's list of users to prove the grounds carry that home, whatever home they are handed",
    'app/engine/specs/whole/__setup__/apart.ts':
        'it reads the real home of the user to prove that a run of the built program never reaches it',
};

// value: the names a file imports the module of os by: each export by the name it is given, read back to its own
// name, and the module whole, by its namespace or its default, as `*`.
function osNames(source: ts.SourceFile): ReadonlyMap<string, string> {
    const names = new Map<string, string>();
    for (const statement of source.statements.filter(ts.isImportDeclaration)) {
        const module = ts.isStringLiteral(statement.moduleSpecifier)
            ? statement.moduleSpecifier.text
            : '';
        const clause = statement.importClause;
        if (!osModules.has(module) || clause === undefined) {
            continue;
        }
        if (clause.name !== undefined) {
            names.set(clause.name.text, '*');
        }
        const bound = clause.namedBindings;
        if (bound !== undefined && ts.isNamespaceImport(bound)) {
            names.set(bound.name.text, '*');
        }
        for (const element of bound !== undefined && ts.isNamedImports(bound)
            ? bound.elements
            : []) {
            names.set(element.name.text, (element.propertyName ?? element.name).text);
        }
    }
    return names;
}

// value: whether a call asks the module of os for something by its name: under the name a file imports it by, or
// through the module imported whole.
function asksOs(node: ts.Node, imported: ReadonlyMap<string, string>, name: string): boolean {
    if (!ts.isCallExpression(node)) {
        return false;
    }
    const callee = unwrapped(node.expression);
    if (ts.isIdentifier(callee)) {
        return imported.get(callee.text) === name && !shadowed(callee);
    }
    return (
        (ts.isPropertyAccessExpression(callee) || ts.isElementAccessExpression(callee)) &&
        keyOf(callee) === name &&
        ts.isIdentifier(callee.expression) &&
        imported.get(callee.expression.text) === '*'
    );
}

// value: whether a node is an environment, a key `env` of anything: `process.env`, `Bun.env`, `import.meta['env']`.
function anEnvironment(node: ts.Expression): boolean {
    const held = unwrapped(node);
    return (
        (ts.isPropertyAccessExpression(held) || ts.isElementAccessExpression(held)) &&
        keyOf(held) === 'env'
    );
}

// value: whether a binding takes `HOME` out of an environment by its name: `const { HOME } = process.env`, under any
// name it is given.
function takesHome(node: ts.Node): boolean {
    if (
        !ts.isVariableDeclaration(node) ||
        !ts.isObjectBindingPattern(node.name) ||
        node.initializer === undefined ||
        !anEnvironment(node.initializer)
    ) {
        return false;
    }
    return node.name.elements.some((element) => {
        const key = element.propertyName ?? element.name;
        return (ts.isIdentifier(key) || ts.isStringLiteral(key)) && key.text === 'HOME';
    });
}

function readsHome(node: ts.Node, imported: ReadonlyMap<string, string>): boolean {
    if (asksOs(node, imported, 'homedir') || takesHome(node)) {
        return true;
    }
    if (!ts.isPropertyAccessExpression(node) && !ts.isElementAccessExpression(node)) {
        return false;
    }
    const of = unwrapped(node.expression);
    const key = keyOf(node);
    return (
        (key === 'homedir' && asksOs(of, imported, 'userInfo')) ||
        (key === 'HOME' &&
            (ts.isPropertyAccessExpression(of) || ts.isElementAccessExpression(of)) &&
            keyOf(of) === 'env')
    );
}

function homeless(tree: Tree): readonly string[] {
    return judgedProofs(tree).flatMap((file) => {
        const source = sourceOf(tree, file);
        const imported = osNames(source);
        const read = nodesOf(source).filter((node) => readsHome(node, imported));
        if (Object.hasOwn(watchingTheHome, file)) {
            return read.length > 0
                ? []
                : [
                      `${file}: listed as a proof that reads the real home, and reads none: its line leaves the list`,
                  ];
        }
        return read.map((node) =>
            at(
                file,
                node,
                `reads the home, ${node.getText()}, in a proof: a proof runs in a folder made for it and is handed that home`,
            ),
        );
    });
}

// invariant: a proof never reads the home of the person who runs it: no `homedir()` of the module of os, no
// `userInfo().homedir`, no `HOME` of an environment, but in the proofs one list names, which read it because the real
// home is what they prove. A path written as the data of a fake system is no reading of the home, so it is not judged
// (PLAN-TS amendment 119 (c)).
export const homeT01: Rule = {
    check: homeless,
    id: 'T-01',
    name: "no proof reads or names the owner's home",
    protects:
        'a proof runs in a folder made for it and is handed that home: the home of the person who runs it is never read',
};

const testers = new Set(['describe', 'it', 'test']);
const skips = new Set(['if', 'skip', 'skipIf', 'todo', 'todoIf']);

const guestModule = '@spwn/test/bin';

// value: the names a file imports, each by the name it is given, read back to its own name and its module.
export function importedNames(
    source: ts.SourceFile,
): ReadonlyMap<string, { module: string; name: string }> {
    const names = new Map<string, { module: string; name: string }>();
    for (const statement of source.statements.filter(ts.isImportDeclaration)) {
        const bound = statement.importClause?.namedBindings;
        if (
            !ts.isStringLiteral(statement.moduleSpecifier) ||
            bound === undefined ||
            !ts.isNamedImports(bound)
        ) {
            continue;
        }
        for (const element of bound.elements) {
            names.set(element.name.text, {
                module: statement.moduleSpecifier.text,
                name: (element.propertyName ?? element.name).text,
            });
        }
    }
    return names;
}

// value: whether a condition is the guest marker asked: `guest(guestMarker)`, both imported from the test package.
function asksTheGuest(node: ts.Expression, imported: ReturnType<typeof importedNames>): boolean {
    const asking = unwrapped(node);
    const [first] = ts.isCallExpression(asking) ? asking.arguments : [];
    if (!ts.isCallExpression(asking) || asking.arguments.length !== 1 || first === undefined) {
        return false;
    }
    const callee = unwrapped(asking.expression);
    const argument = unwrapped(first);
    const asked = ts.isIdentifier(callee) ? imported.get(callee.text) : undefined;
    const marker = ts.isIdentifier(argument) ? imported.get(argument.text) : undefined;
    return (
        asked?.module === guestModule &&
        asked.name === 'guest' &&
        marker?.module === guestModule &&
        marker.name === 'guestMarker'
    );
}

// value: whether a skip is the other branch of the choice of a marked guest: what the guest marker chooses,
// `guest(guestMarker) ? describe : describe.skip`, or a choice whose other branch is the `onGuest` a file imports
// ("Machines, revised", PLAN-TS amendment 119 (c)).
function guestChoice(node: ts.Node, imported: ReturnType<typeof importedNames>): boolean {
    const choice = node.parent;
    if (
        !ts.isConditionalExpression(choice) ||
        (choice.whenTrue !== node && choice.whenFalse !== node)
    ) {
        return false;
    }
    const other = unwrapped(choice.whenTrue === node ? choice.whenFalse : choice.whenTrue);
    return (
        (choice.whenFalse === node && asksTheGuest(choice.condition, imported)) ||
        (ts.isIdentifier(other) && imported.get(other.text)?.name === 'onGuest' && !shadowed(other))
    );
}

function skipped(tree: Tree): readonly string[] {
    return judgedProofs(tree).flatMap((file) => {
        const source = sourceOf(tree, file);
        const imported = importedNames(source);
        return nodesOf(source).flatMap((node) =>
            ts.isPropertyAccessExpression(node) &&
            skips.has(node.name.text) &&
            testers.has(rootOf(node.expression)?.text ?? '') &&
            !guestChoice(node, imported)
                ? [
                      at(
                          file,
                          node,
                          `skips a test, ${node.getText()}: a test that does not run proves nothing; it runs, or it is deleted`,
                      ),
                  ]
                : [],
        );
    });
}

// invariant: no test is skipped: no `skip`, `skipIf`, `if`, `todo` or `todoIf` of a test or a suite, but the one
// choice a suite of the real kernel makes, to run on a marked guest alone and be skipped elsewhere.
export const skippedT05: Rule = {
    check: skipped,
    id: 'T-05',
    name: 'no test is skipped',
    protects:
        'a test runs or is deleted: no skip, and no condition that hides a test, but the choice of a marked guest',
};
