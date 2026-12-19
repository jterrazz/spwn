import ts from 'typescript';

import type { Rule } from '../rule.ts';
import { declares, nodesOf, rootOf, sourceOf, unwrapped } from '../syntax.ts';
import type { Tree } from '../tree.ts';
import { at, importedNames, judgedProofs } from './proofs.ts';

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

function declaredIn(statements: readonly ts.Statement[]): readonly string[] {
    return statements
        .filter(ts.isVariableStatement)
        .flatMap((statement) => statement.declarationList.declarations)
        .flatMap((each) => (ts.isIdentifier(each.name) ? [each.name.text] : []));
}

// value: the functions handed to a call of one of the names, or to what its `each` makes.
function handedTo(
    source: ts.SourceFile,
    names: ReadonlySet<string>,
): readonly ts.SignatureDeclaration[] {
    return nodesOf(source).flatMap((node) => {
        if (!ts.isCallExpression(node)) {
            return [];
        }
        const callee = unwrapped(node.expression);
        const named = rootOf(ts.isCallExpression(callee) ? callee.expression : callee);
        return named !== undefined && names.has(named.text)
            ? node.arguments.filter((argument) => ts.isFunctionLike(argument))
            : [];
    });
}

// value: the bodies of the suites a file declares: the blocks of the functions handed to `describe`.
function suiteBodies(source: ts.SourceFile): readonly ts.Block[] {
    return handedTo(source, new Set(['describe'])).flatMap((suite) =>
        (ts.isArrowFunction(suite) || ts.isFunctionExpression(suite)) && ts.isBlock(suite.body)
            ? [suite.body]
            : [],
    );
}

// value: the names a test shares with the others: the variables of its module and of its suites, and what the file
// imports, whose objects every test of the run holds.
function sharedNames(source: ts.SourceFile): ReadonlySet<string> {
    return new Set([
        ...declaredIn(source.statements),
        ...suiteBodies(source).flatMap((body) => declaredIn(body.statements)),
        ...importedNames(source).keys(),
        ...source.statements.filter(ts.isImportDeclaration).flatMap((statement) => {
            const clause = statement.importClause;
            const bound = clause?.namedBindings;
            return [
                ...(clause?.name === undefined ? [] : [clause.name.text]),
                ...(bound !== undefined && ts.isNamespaceImport(bound) ? [bound.name.text] : []),
            ];
        }),
    ]);
}

// value: the names a file calls a hook before the tests by: its own, or the name it imports it under.
function hookNames(source: ts.SourceFile): ReadonlySet<string> {
    return new Set([
        ...hooks,
        ...[...importedNames(source)].flatMap(([local, from]) =>
            hooks.has(from.name) ? [local] : [],
        ),
    ]);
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

// value: whether a name is declared again between where it is written and the test that writes it, the test included.
function ownedBy(name: ts.Identifier, test: ts.Node): boolean {
    for (let up = name.parent; up !== test.parent && !ts.isSourceFile(up); up = up.parent) {
        if (declares(up, name.text)) {
            return true;
        }
    }
    return false;
}

function ordered(tree: Tree): readonly string[] {
    return judgedProofs(tree)
        .filter((file) => /\.(?:test|spec)\.[cm]?tsx?$/u.test(file))
        .flatMap((file) => {
            const source = sourceOf(tree, file);
            const shared = sharedNames(source);
            const hooked = hookNames(source);
            const writes = handedTo(source, new Set(['it', 'test'])).flatMap((body) =>
                inside(body).flatMap((node) => {
                    const left = written(node);
                    const root = left === undefined ? undefined : rootOf(left);
                    return root !== undefined && shared.has(root.text) && !ownedBy(root, body)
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
                hooked.has(node.expression.text)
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

// invariant: no test depends on another: a test writes no variable of its module or of its suite, nor a field of a
// value its file imports, and no hook prepares a state before the tests, under any name it is imported by; a hook
// after each test, which cleans, is no order between them.
export const orderedT06: Rule = {
    check: ordered,
    id: 'T-06',
    name: 'no test depends on another',
    protects:
        'a test builds its own state: it writes no variable of its module, and no hook prepares one before the tests',
};
