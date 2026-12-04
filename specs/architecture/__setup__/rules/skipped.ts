import ts from 'typescript';

import { resolved } from '../resolve.ts';
import type { Rule } from '../rule.ts';
import { nodesOf, rootOf, shadowed, sourceOf, unwrapped } from '../syntax.ts';
import type { Tree } from '../tree.ts';
import { keyOf } from './loaders.ts';
import { at, importedNames, judgedProofs } from './proofs.ts';

type Imported = ReturnType<typeof importedNames>;

const testers = new Set(['describe', 'it', 'test']);
const skips = new Set(['if', 'runIf', 'skip', 'skipIf', 'todo', 'todoIf']);
const platforms = new Set(['darwin', 'linux']);

const guestModule = '@spwn/test/bin';

// value: whether a condition is the guest marker asked: `guest(guestMarker)`, both imported from the test package.
function asksTheGuest(node: ts.Expression, imported: Imported): boolean {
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

// value: whether a name is a tester: its own name, or a name it is imported under (`import { describe as suite }`).
function aTester(name: ts.Identifier | undefined, imported: Imported): boolean {
    if (name === undefined) {
        return false;
    }
    return testers.has(name.text) || testers.has(imported.get(name.text)?.name ?? '');
}

// value: the string a constant of the file is bound to, `const k = 'skip'`, read where a key is written by a name.
function constantText(name: ts.Identifier, source: ts.SourceFile): string | undefined {
    const bound = source.statements
        .filter(ts.isVariableStatement)
        .filter(
            (statement) =>
                statement.declarationList.getFirstToken(source)?.kind ===
                ts.SyntaxKind.ConstKeyword,
        )
        .flatMap((statement) => statement.declarationList.declarations)
        .find(
            (declaration) =>
                ts.isIdentifier(declaration.name) && declaration.name.text === name.text,
        )?.initializer;
    const text = bound === undefined ? undefined : unwrapped(bound);
    return text !== undefined && ts.isStringLiteralLike(text) ? text.text : undefined;
}

// value: the key a node reads: written as a name or a string, or a constant of the file holding one (`describe[k]`).
function keyRead(
    node: ts.ElementAccessExpression | ts.PropertyAccessExpression,
    source: ts.SourceFile,
): string | undefined {
    const written = keyOf(node);
    if (written !== undefined || !ts.isElementAccessExpression(node)) {
        return written;
    }
    const key = unwrapped(node.argumentExpression);
    return ts.isIdentifier(key) ? constantText(key, source) : undefined;
}

// value: whether a node is a skip of a tester, by its name, its written key or a constant key, or taken out of the
// tester by its name: `describe.skip`, `test['skipIf']`, `describe[k]`, `const { skip } = describe`.
function aSkip(node: ts.Node, imported: Imported): boolean {
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
        return (
            skips.has(keyRead(node, node.getSourceFile()) ?? '') &&
            aTester(rootOf(node.expression), imported)
        );
    }
    return takenOut(node, imported);
}

// value: whether a binding takes a skip out of a tester by its name: `const { skip } = describe`.
function takenOut(node: ts.Node, imported: Imported): boolean {
    if (!ts.isBindingElement(node) || !ts.isObjectBindingPattern(node.parent)) {
        return false;
    }
    const declaration = node.parent.parent;
    const key = node.propertyName ?? node.name;
    const taken = ts.isIdentifier(key) || ts.isStringLiteralLike(key) ? key.text : '';
    return (
        ts.isVariableDeclaration(declaration) &&
        declaration.initializer !== undefined &&
        skips.has(taken) &&
        aTester(rootOf(unwrapped(declaration.initializer)), imported)
    );
}

// value: whether a choice is the marked guest's: `guest(guestMarker) ? describe : describe.skip`.
function markedChoice(node: ts.Expression, imported: Imported): boolean {
    const choice = unwrapped(node);
    if (!ts.isConditionalExpression(choice) || !asksTheGuest(choice.condition, imported)) {
        return false;
    }
    const run = unwrapped(choice.whenTrue);
    return (
        ts.isIdentifier(run) &&
        run.text === 'describe' &&
        aSkip(unwrapped(choice.whenFalse), imported)
    );
}

// value: whether a file declares `onGuest` as the marked guest's choice and exports it.
function declaresTheGuest(tree: Tree, file: string): boolean {
    if (tree.files.read(file) === undefined) {
        return false;
    }
    const source = sourceOf(tree, file);
    const imported = importedNames(source);
    return source.statements
        .filter(ts.isVariableStatement)
        .some(
            (statement) =>
                (statement.modifiers ?? []).some(
                    (each) => each.kind === ts.SyntaxKind.ExportKeyword,
                ) &&
                statement.declarationList.declarations.some(
                    (declaration) =>
                        ts.isIdentifier(declaration.name) &&
                        declaration.name.text === 'onGuest' &&
                        declaration.initializer !== undefined &&
                        markedChoice(declaration.initializer, imported),
                ),
        );
}

// value: whether a name is the `onGuest` a file imports from a file that declares it as the marked guest's choice.
function theGuest(tree: Tree, file: string, node: ts.Expression, imported: Imported): boolean {
    const from = ts.isIdentifier(node) && !shadowed(node) ? imported.get(node.text) : undefined;
    if (from?.name !== 'onGuest') {
        return false;
    }
    const target = resolved(tree, file, from.module);
    return target.kind === 'local' && declaresTheGuest(tree, target.path);
}

// value: whether a condition asks the platform alone: `process.platform === 'darwin'`, its negation, or a constant
// of the file bound to one (enclave's `mac`).
function asksThePlatform(node: ts.Expression, source: ts.SourceFile, bound = true): boolean {
    const asked = unwrapped(node);
    if (ts.isPrefixUnaryExpression(asked) && asked.operator === ts.SyntaxKind.ExclamationToken) {
        return asksThePlatform(asked.operand, source, bound);
    }
    if (ts.isIdentifier(asked)) {
        return bound && platformConstant(asked.text, source);
    }
    if (!ts.isBinaryExpression(asked)) {
        return false;
    }
    const equal = [
        ts.SyntaxKind.EqualsEqualsEqualsToken,
        ts.SyntaxKind.ExclamationEqualsEqualsToken,
    ].includes(asked.operatorToken.kind);
    const sides = [unwrapped(asked.left), unwrapped(asked.right)];
    return (
        equal &&
        sides.some(
            (side) =>
                ts.isPropertyAccessExpression(side) &&
                side.name.text === 'platform' &&
                ts.isIdentifier(side.expression) &&
                side.expression.text === 'process',
        ) &&
        sides.some((side) => ts.isStringLiteral(side) && platforms.has(side.text))
    );
}

function platformConstant(name: string, source: ts.SourceFile): boolean {
    return source.statements
        .filter(ts.isVariableStatement)
        .filter(
            (statement) =>
                statement.declarationList.getFirstToken(source)?.kind ===
                ts.SyntaxKind.ConstKeyword,
        )
        .flatMap((statement) => statement.declarationList.declarations)
        .some(
            (declaration) =>
                ts.isIdentifier(declaration.name) &&
                declaration.name.text === name &&
                declaration.initializer !== undefined &&
                asksThePlatform(declaration.initializer, source, false),
        );
}

// value: whether a skip is the other branch of a marked guest's choice: what the guest marker chooses,
// `guest(guestMarker) ? describe : describe.skip`, or a choice of the platform whose other branch is the `onGuest` a
// file imports from the file that declares it so ("Machines, revised", PLAN-TS amendment 119 (c)).
function guestChoice(tree: Tree, file: string, node: ts.Node, imported: Imported): boolean {
    const choice = node.parent;
    if (
        !ts.isConditionalExpression(choice) ||
        (choice.whenTrue !== node && choice.whenFalse !== node)
    ) {
        return false;
    }
    const other = unwrapped(choice.whenTrue === node ? choice.whenFalse : choice.whenTrue);
    return (
        (choice.whenFalse === node && markedChoice(choice, imported)) ||
        (asksThePlatform(choice.condition, node.getSourceFile()) &&
            theGuest(tree, file, other, imported))
    );
}

function skipped(tree: Tree): readonly string[] {
    return judgedProofs(tree).flatMap((file) => {
        const source = sourceOf(tree, file);
        const imported = importedNames(source);
        return nodesOf(source).flatMap((node) =>
            aSkip(node, imported) && !guestChoice(tree, file, node, imported)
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

// invariant: no test is skipped: no `skip`, `skipIf`, `if`, `runIf`, `todo` or `todoIf` of a test or a suite, by its
// name, its written key or a constant key, taken out of it by its name, or of a tester imported under another name, but the one choice a suite of the real kernel makes, to run on a marked guest alone and be skipped
// elsewhere, and a choice of the platform between a skip and that suite.
export const skippedT05: Rule = {
    check: skipped,
    id: 'T-05',
    name: 'no test is skipped',
    protects:
        'a test runs or is deleted: no skip, and no condition that hides a test, but the choice of a marked guest',
};
