import ts from 'typescript';

import { proof, within, zoneScripts } from '../place.ts';
import type { Rule } from '../rule.ts';
import { lineOf, nodesOf, rootOf, shadowed, sourceOf, unwrapped } from '../syntax.ts';
import type { Tree } from '../tree.ts';
import { keyOf } from './loaders.ts';

// value: the window, whose tests were TypeScript before the port and which the oracle's rules of the proofs, written
// on Go, never read; its own toolchain judges them.
const window = 'app/desktop';

// value: the proofs the rules of the proofs read: every proof of the zones, the window's aside.
export function judgedProofs(tree: Tree): readonly string[] {
    return zoneScripts(tree).filter((file) => proof(tree, file) && !within(file, window));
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
        ts.isPropertyAccessExpression(callee) &&
        callee.name.text === name &&
        ts.isIdentifier(callee.expression) &&
        imported.get(callee.expression.text) === '*'
    );
}

function readsHome(node: ts.Node, imported: ReadonlyMap<string, string>): boolean {
    if (asksOs(node, imported, 'homedir')) {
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

// value: whether a skip is the other branch of the choice of a marked guest: `onGuest` or what a guest chooses,
// `guest(marker) ? describe : describe.skip` bound to `onGuest` ("Machines, revised", PLAN-TS amendment 119 (c)).
function guestChoice(node: ts.Node): boolean {
    const choice = node.parent;
    if (
        !ts.isConditionalExpression(choice) ||
        (choice.whenTrue !== node && choice.whenFalse !== node)
    ) {
        return false;
    }
    const other = unwrapped(choice.whenTrue === node ? choice.whenFalse : choice.whenTrue);
    const bound = choice.parent;
    return (
        (ts.isIdentifier(other) && other.text === 'onGuest') ||
        (ts.isVariableDeclaration(bound) &&
            ts.isIdentifier(bound.name) &&
            bound.name.text === 'onGuest')
    );
}

function skipped(tree: Tree): readonly string[] {
    return judgedProofs(tree).flatMap((file) =>
        nodesOf(sourceOf(tree, file)).flatMap((node) =>
            ts.isPropertyAccessExpression(node) &&
            skips.has(node.name.text) &&
            testers.has(rootOf(node.expression)?.text ?? '') &&
            !guestChoice(node)
                ? [
                      at(
                          file,
                          node,
                          `skips a test, ${node.getText()}: a test that does not run proves nothing; it runs, or it is deleted`,
                      ),
                  ]
                : [],
        ),
    );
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

const hooks = new Set(['beforeAll', 'beforeEach']);
const writing = new Set([
    ts.SyntaxKind.EqualsToken,
    ts.SyntaxKind.PlusEqualsToken,
    ts.SyntaxKind.MinusEqualsToken,
    ts.SyntaxKind.AsteriskEqualsToken,
    ts.SyntaxKind.SlashEqualsToken,
    ts.SyntaxKind.BarBarEqualsToken,
    ts.SyntaxKind.AmpersandAmpersandEqualsToken,
    ts.SyntaxKind.QuestionQuestionEqualsToken,
]);

function moduleNames(source: ts.SourceFile): ReadonlySet<string> {
    return new Set(
        source.statements
            .filter(ts.isVariableStatement)
            .flatMap((statement) => statement.declarationList.declarations)
            .flatMap((each) => (ts.isIdentifier(each.name) ? [each.name.text] : [])),
    );
}

function written(node: ts.Node): ts.Expression | undefined {
    if (ts.isBinaryExpression(node) && writing.has(node.operatorToken.kind)) {
        return node.left;
    }
    const counted =
        (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) &&
        (node.operator === ts.SyntaxKind.PlusPlusToken ||
            node.operator === ts.SyntaxKind.MinusMinusToken);
    return counted ? node.operand : undefined;
}

// value: the bodies of the tests a file declares: the functions handed to `test` or `it`, or to what their `each` makes.
function testBodies(source: ts.SourceFile): readonly ts.Node[] {
    return nodesOf(source).flatMap((node) => {
        if (!ts.isCallExpression(node)) {
            return [];
        }
        const callee = unwrapped(node.expression);
        const named = rootOf(ts.isCallExpression(callee) ? callee.expression : callee);
        return named !== undefined && (named.text === 'test' || named.text === 'it')
            ? node.arguments.filter((argument) => ts.isFunctionLike(argument))
            : [];
    });
}

// value: every node under a node, each before its children.
function inside(node: ts.Node): readonly ts.Node[] {
    const found: ts.Node[] = [];
    const visit = (child: ts.Node): void => {
        found.push(child);
        ts.forEachChild(child, visit);
    };
    ts.forEachChild(node, visit);
    return found;
}

function ordered(tree: Tree): readonly string[] {
    return judgedProofs(tree)
        .filter((file) => /\.(?:test|spec)\.[cm]?tsx?$/u.test(file))
        .flatMap((file) => {
            const source = sourceOf(tree, file);
            const shared = moduleNames(source);
            const writes = testBodies(source).flatMap((body) =>
                inside(body).flatMap((node) => {
                    const left = written(node);
                    const root = left === undefined ? undefined : rootOf(left);
                    return root !== undefined && shared.has(root.text) && !shadowed(root)
                        ? [
                              at(
                                  file,
                                  node,
                                  `writes \`${root.text}\`, a variable of the module, in a test: a test that leaves a state behind orders the tests; the state is built in the test`,
                              ),
                          ]
                        : [];
                }),
            );
            const prepared = nodesOf(source).flatMap((node) =>
                ts.isCallExpression(node) &&
                ts.isIdentifier(node.expression) &&
                hooks.has(node.expression.text)
                    ? [
                          at(
                              file,
                              node,
                              `prepares a state with ${node.expression.text} before the tests: a test that leaves a state behind orders the tests; the state is built in the test`,
                          ),
                      ]
                    : [],
            );
            return [...prepared, ...writes];
        });
}

// invariant: no test depends on another: a test writes no variable of its module, and no hook prepares a state
// before the tests; a hook after each test, which cleans, is no order between them.
export const orderedT06: Rule = {
    check: ordered,
    id: 'T-06',
    name: 'no test depends on another',
    protects:
        'a test builds its own state: it writes no variable of its module, and no hook prepares one before the tests',
};
