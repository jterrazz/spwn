import ts from 'typescript';

import { fieldOf, listOf, parsed } from '../fields.ts';
import { brickOf } from '../place.ts';
import type { Rule } from '../rule.ts';
import { lineOf, nodesOf, productFiles, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';

// value: one `new Mode({...})` as the code declares it: its file and line, and the literals of its code, its sentence
// and its repair, with the node its code is written in.
type DeclaredMode = {
    readonly code: string;
    readonly file: string;
    readonly line: number;
    readonly literal: ts.Node | undefined;
    readonly repair: string;
    readonly when: string;
};

function textOfNode(node: ts.Node | undefined): string {
    return node !== undefined && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
        ? node.text
        : '';
}

function isMode(node: ts.Node): node is ts.NewExpression {
    if (!ts.isNewExpression(node)) {
        return false;
    }
    const made = node.expression;
    return (
        (ts.isIdentifier(made) && made.text === 'Mode') ||
        (ts.isPropertyAccessExpression(made) && made.name.text === 'Mode')
    );
}

function fieldNamed(fields: ts.ObjectLiteralExpression, key: string): ts.Expression | undefined {
    for (const property of fields.properties) {
        if (
            ts.isPropertyAssignment(property) &&
            (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) &&
            property.name.text === key
        ) {
            return property.initializer;
        }
    }
    return undefined;
}

// value: the modes a file declares, in its order.
export function modesOf(tree: Tree, file: string): readonly DeclaredMode[] {
    return nodesOf(sourceOf(tree, file))
        .filter(isMode)
        .flatMap((node) => {
            const fields = node.arguments?.[0];
            if (fields === undefined || !ts.isObjectLiteralExpression(fields)) {
                return [];
            }
            const literal = fieldNamed(fields, 'code');
            return [
                {
                    code: textOfNode(literal),
                    file,
                    line: lineOf(node),
                    literal,
                    repair: textOfNode(fieldNamed(fields, 'repair')),
                    when: textOfNode(fieldNamed(fields, 'when')),
                },
            ];
        });
}

// value: the nouns a code of a brick may open with: its own name, and the noun of each call it publishes.
function nounsOf(tree: Tree, brick: string): readonly string[] {
    const declaration = tree.bricks.get(brick)?.declaration ?? '';
    const calls = listOf(fieldOf(parsed(tree.files.read(`${brick}/${declaration}`))?.publishes, 'calls'));
    const nouns = [`${brick.slice(brick.lastIndexOf('/') + 1)}.`];
    for (const call of calls) {
        const at = call.indexOf('.');
        if (at !== -1 && !nouns.includes(`${call.slice(0, at)}.`)) {
            nouns.push(`${call.slice(0, at)}.`);
        }
    }
    return nouns;
}

function ownedMode(mode: DeclaredMode, nouns: readonly string[]): string | undefined {
    if (mode.code !== '' && !nouns.some((noun) => mode.code.startsWith(noun))) {
        return `${mode.file}:${String(mode.line)}: the code \`${mode.code}\` does not open with \`${nouns[0] ?? ''}\`: a failure is the unit's own, and its code says whose`;
    }
    if (mode.when === '') {
        return `${mode.file}:${String(mode.line)}: the failure \`${mode.code}\` says no \`When\`: it is written where it is declared`;
    }
    return mode.repair === ''
        ? `${mode.file}:${String(mode.line)}: the failure \`${mode.code}\` says no \`Repair\`: it tells what to do`
        : undefined;
}

// invariant: a code opens with the name of the unit that declares it, or with the noun of a call it publishes, and
// its sentence and its repair are written.
export const owned: Rule = {
    check(tree) {
        return productFiles(tree).flatMap((file) => {
            const brick = brickOf(tree, file);
            if (brick === '') {
                return [];
            }
            const nouns = nounsOf(tree, brick);
            return modesOf(tree, file).flatMap((mode) => {
                const wrong = ownedMode(mode, nouns);
                return wrong === undefined ? [] : [wrong];
            });
        });
    },
    id: 'E-01',
    name: "a failure is its unit's own and says its repair",
    protects:
        'a code opens with the name of the unit that declares it, or with the noun of the calls it publishes, which the API holds a part\'s codes to, and its sentence and its repair are written: a person who meets the failure knows whose it is and what to do',
};

// invariant: a code names one failure: two modes never share one, and no text of the code that ships spells it
// outside its declaration.
export const coded: Rule = {
    check(tree) {
        const files = productFiles(tree);
        const declared = new Map<string, string>();
        const said: string[] = [];
        const declarations = new Set<ts.Node>();
        for (const file of files) {
            for (const mode of modesOf(tree, file)) {
                if (mode.literal !== undefined) {
                    declarations.add(mode.literal);
                }
                if (mode.code === '') {
                    continue;
                }
                const first = declared.get(mode.code);
                if (first === undefined) {
                    declared.set(mode.code, `${mode.file}:${String(mode.line)}`);
                } else {
                    said.push(
                        `${mode.file}:${String(mode.line)}: the code \`${mode.code}\` is declared again: ${first} declares it first`,
                    );
                }
            }
        }
        for (const file of files) {
            for (const node of nodesOf(sourceOf(tree, file))) {
                const text = textOfNode(node);
                if (text !== '' && !declarations.has(node) && declared.has(text)) {
                    said.push(
                        `${file}:${String(lineOf(node))}: spells the code \`${text}\` outside its declaration: the mode is named, never its code`,
                    );
                }
            }
        }
        return said;
    },
    id: 'E-02',
    name: 'a code is declared once',
    protects:
        'a code names one failure: two modes never share one, and no text of the code that ships spells it outside its declaration',
};
