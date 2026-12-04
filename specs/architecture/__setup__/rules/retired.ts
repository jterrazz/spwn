import ts from 'typescript';

import { literal } from '../member.ts';
import { kernel, proof, zoneScripts } from '../place.ts';
import { resolved } from '../resolve.ts';
import type { Rule } from '../rule.ts';
import { nodesOf, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';

// value: the brick that gives the retired keys, and the one file of a folder that names an old shape.
const schema = `${kernel}/schema`;
const retiredFile = 'retired.ts';

function ofSchema(tree: Tree, file: string, specifier: string): boolean {
    const target = resolved(tree, file, specifier);
    return target.kind === 'local' && target.path.startsWith(`${schema}/`);
}

function specifiersOf(source: ts.SourceFile): readonly string[] {
    const found = source.statements.flatMap((statement) =>
        ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)
            ? [literal(statement.moduleSpecifier) ?? '']
            : [],
    );
    return [...new Set(found)];
}

// value: the names a file calls the schema's `retired` by, under any name.
function retiredNames(tree: Tree, file: string, source: ts.SourceFile): ReadonlySet<string> {
    const names = new Set<string>();
    for (const statement of source.statements.filter(ts.isImportDeclaration)) {
        const bound = statement.importClause?.namedBindings;
        if (
            bound === undefined ||
            !ts.isNamedImports(bound) ||
            !ofSchema(tree, file, literal(statement.moduleSpecifier) ?? '')
        ) {
            continue;
        }
        for (const element of bound.elements) {
            if (!element.isTypeOnly && (element.propertyName ?? element.name).text === 'retired') {
                names.add(element.name.text);
            }
        }
    }
    return names;
}

function namesRetired(tree: Tree, file: string, source: ts.SourceFile): boolean {
    const names = retiredNames(tree, file, source);
    return nodesOf(source).some(
        (node) =>
            ts.isCallExpression(node) &&
            ts.isIdentifier(node.expression) &&
            names.has(node.expression.text),
    );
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
