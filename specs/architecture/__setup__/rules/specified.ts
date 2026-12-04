import ts from 'typescript';

import { brickOf, proof, zoneScripts } from '../place.ts';
import type { Rule } from '../rule.ts';
import { importsOf, lineOf, nodesOf, productFiles, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';

// value: the name an element of a list reaches a value by: `gone` of `gone` and of `contract.gone`.
function nameOf(node: ts.Expression): string | undefined {
    if (ts.isIdentifier(node)) {
        return node.text;
    }
    return ts.isPropertyAccessExpression(node) ? node.name.text : undefined;
}

function keyed(property: ts.PropertyAssignment, key: string): boolean {
    return (
        (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) &&
        property.name.text === key
    );
}

// value: the code a `new Mode` writes, when it is given one object whose code is a text.
function codeOf(node: ts.Expression | undefined): string | undefined {
    if (node === undefined || !ts.isNewExpression(node) || nameOf(node.expression) !== 'Mode') {
        return undefined;
    }
    const [given] = node.arguments ?? [];
    const code =
        given !== undefined && ts.isObjectLiteralExpression(given)
            ? given.properties.find(
                  (property): property is ts.PropertyAssignment =>
                      ts.isPropertyAssignment(property) && keyed(property, 'code'),
              )?.initializer
            : undefined;
    return code !== undefined &&
        (ts.isStringLiteral(code) || ts.isNoSubstitutionTemplateLiteral(code))
        ? code.text
        : undefined;
}

// value: the module of the extension API, whose `Mode` is the oracle's `extension.Mode`: E-03 read the kernel's
// `failure.Mode` alone (modes.go:61-70), so a failure an extension declares is held by its stories, not by this rule.
const extensionApi = '@spwn/core/extension';

// value: the codes of the failures the product declares, under their brick and their name, and under their name alone.
function codesOf(tree: Tree): ReadonlyMap<string, readonly string[]> {
    const codes = new Map<string, string[]>();
    const add = (key: string, code: string): void => {
        codes.set(key, [...(codes.get(key) ?? []), code]);
    };
    for (const file of productFiles(tree)) {
        const source = sourceOf(tree, file);
        if (importsOf(source).get('Mode') === extensionApi) {
            continue;
        }
        for (const node of nodesOf(source)) {
            const code = ts.isVariableDeclaration(node) ? codeOf(node.initializer) : undefined;
            if (
                code !== undefined &&
                ts.isVariableDeclaration(node) &&
                ts.isIdentifier(node.name)
            ) {
                add(`${brickOf(tree, file)} ${node.name.text}`, code);
                add(node.name.text, code);
            }
        }
    }
    return codes;
}

// value: the operators of a comparison, whose sides are asserted.
const comparisons: ReadonlySet<ts.SyntaxKind> = new Set([
    ts.SyntaxKind.EqualsEqualsEqualsToken,
    ts.SyntaxKind.ExclamationEqualsEqualsToken,
    ts.SyntaxKind.EqualsEqualsToken,
    ts.SyntaxKind.ExclamationEqualsToken,
]);

// value: whether a node holds what it is given where an outcome is asserted: an argument, an element of a list or the
// value of one of an object's fields.
function holding(node: ts.Node): boolean {
    return (
        ts.isCallExpression(node) ||
        ts.isNewExpression(node) ||
        ts.isArrayLiteralExpression(node) ||
        ts.isObjectLiteralExpression(node) ||
        ts.isPropertyAssignment(node)
    );
}

// value: whether a node only carries the words it is given up: parentheses, the arithmetic that joins words, a
// template.
function carrying(node: ts.Node): boolean {
    return (
        ts.isParenthesizedExpression(node) ||
        ts.isBinaryExpression(node) ||
        ts.isTemplateSpan(node) ||
        ts.isTemplateExpression(node)
    );
}

// value: the calls that name a test or a group of tests by their first argument.
const naming: ReadonlySet<string> = new Set(['describe', 'it', 'test']);

// value: the name a call is reached by at its root: `test` of `test`, of `test.skip` and of `test.each(cases)`.
function rootOf(node: ts.Expression): string | undefined {
    if (ts.isIdentifier(node)) {
        return node.text;
    }
    if (ts.isPropertyAccessExpression(node)) {
        return rootOf(node.expression);
    }
    return ts.isCallExpression(node) ? rootOf(node.expression) : undefined;
}

// value: whether a node is a test's title, the first argument of a call that names a test, never the cases a
// `.each` is given.
function titling(node: ts.Node, call: ts.Node): boolean {
    return (
        ts.isCallExpression(call) &&
        call.arguments[0] === node &&
        !(ts.isPropertyAccessExpression(call.expression) && call.expression.name.text === 'each') &&
        naming.has(rootOf(call.expression) ?? '')
    );
}

// value: whether a node stands where an outcome is asserted, through the arithmetic that joins words: an argument, a
// side of a comparison, an element of a list or the value of one of an object's fields; a test's title asserts
// nothing.
function asserting(node: ts.Node): boolean {
    for (let from = node, up = node.parent; !ts.isSourceFile(up); from = up, up = up.parent) {
        if (titling(from, up)) {
            return false;
        }
        if (holding(up) || (ts.isBinaryExpression(up) && comparisons.has(up.operatorToken.kind))) {
            return true;
        }
        if (!carrying(up)) {
            return false;
        }
    }
    return false;
}

// value: what the proofs of the tree say a call ends in: every text they put where an outcome is asserted, the written
// words of a template included as the oracle read the format of a `Sprintf`, joined, and the failures they name by
// their `.code`; a code in a comment, or a constant nothing compares, says nothing.
function assertions(tree: Tree): { readonly said: string; readonly named: ReadonlySet<string> } {
    const said: string[] = [];
    const named = new Set<string>();
    for (const file of zoneScripts(tree).filter((path) => proof(tree, path))) {
        for (const node of nodesOf(sourceOf(tree, file))) {
            if (
                (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
                asserting(node)
            ) {
                said.push(node.text);
            }
            if (ts.isTemplateExpression(node) && asserting(node)) {
                said.push(node.head.text, ...node.templateSpans.map((span) => span.literal.text));
            }
            if (
                ts.isPropertyAccessExpression(node) &&
                node.name.text === 'code' &&
                asserting(node)
            ) {
                named.add(nameOf(node.expression) ?? '');
            }
        }
    }
    return { named, said: said.join('\n') };
}

// value: the failures a declaration lists as its `errors`, each with the node that names it.
function listed(source: ts.SourceFile): readonly ts.Expression[] {
    return nodesOf(source).flatMap((node) =>
        ts.isPropertyAssignment(node) &&
        keyed(node, 'errors') &&
        ts.isArrayLiteralExpression(node.initializer)
            ? [...node.initializer.elements]
            : [],
    );
}

// invariant: every failure a call lists among its `errors` is one a proof ends in: its code is a text a proof
// asserts, or the proof names the failure by its `.code`.
export const specified: Rule = {
    check(tree) {
        const codes = codesOf(tree);
        const { named, said } = assertions(tree);
        return productFiles(tree).flatMap((file) =>
            listed(sourceOf(tree, file)).flatMap((element) => {
                const name = nameOf(element) ?? '';
                const own = codes.get(`${brickOf(tree, file)} ${name}`) ?? [];
                return (own.length > 0 ? own : (codes.get(name) ?? []))
                    .filter((code) => !said.includes(code) && !named.has(name))
                    .map(
                        (code) =>
                            `${file}:${String(lineOf(element))}: declares \`${code}\` and no spec ends in it: a proof raises the code, and says its sentence`,
                    );
            }),
        );
    },
    id: 'E-03',
    name: 'every declared outcome has a spec',
    protects:
        'a mode a call declares is one a spec ends in: a failure no proof reaches is a sentence nobody has read',
};
