import ts from 'typescript';

import { brickOf, proof, zoneScripts } from '../place.ts';
import type { Rule } from '../rule.ts';
import { lineOf, nodesOf, productFiles, sourceOf } from '../syntax.ts';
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
    return code !== undefined && (ts.isStringLiteral(code) || ts.isNoSubstitutionTemplateLiteral(code))
        ? code.text
        : undefined;
}

// value: the codes of the failures the product declares, under their brick and their name, and under their name alone.
function codesOf(tree: Tree): ReadonlyMap<string, readonly string[]> {
    const codes = new Map<string, string[]>();
    const add = (key: string, code: string): void => {
        codes.set(key, [...(codes.get(key) ?? []), code]);
    };
    for (const file of productFiles(tree)) {
        for (const node of nodesOf(sourceOf(tree, file))) {
            const code = ts.isVariableDeclaration(node) ? codeOf(node.initializer) : undefined;
            if (code !== undefined && ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
                add(`${brickOf(tree, file)} ${node.name.text}`, code);
                add(node.name.text, code);
            }
        }
    }
    return codes;
}

// value: whether a node stands where an outcome is asserted, through the arithmetic that joins words: an argument, a
// side of a comparison, an element of a list or the value of one of an object's fields.
function asserting(node: ts.Node): boolean {
    for (let up = node.parent; !ts.isSourceFile(up); up = up.parent) {
        if (ts.isBinaryExpression(up)) {
            const operator = up.operatorToken.kind;
            if (
                operator === ts.SyntaxKind.EqualsEqualsEqualsToken ||
                operator === ts.SyntaxKind.ExclamationEqualsEqualsToken ||
                operator === ts.SyntaxKind.EqualsEqualsToken ||
                operator === ts.SyntaxKind.ExclamationEqualsToken
            ) {
                return true;
            }
            continue;
        }
        if (
            ts.isCallExpression(up) ||
            ts.isNewExpression(up) ||
            ts.isArrayLiteralExpression(up) ||
            ts.isObjectLiteralExpression(up) ||
            ts.isPropertyAssignment(up)
        ) {
            return true;
        }
        if (!ts.isParenthesizedExpression(up) && !ts.isTemplateSpan(up) && !ts.isTemplateExpression(up)) {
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
            if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && asserting(node)) {
                said.push(node.text);
            }
            if (ts.isTemplateExpression(node) && asserting(node)) {
                said.push(node.head.text, ...node.templateSpans.map((span) => span.literal.text));
            }
            if (ts.isPropertyAccessExpression(node) && node.name.text === 'code' && asserting(node)) {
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
