import ts from 'typescript';

import { listOf, parsed, textOf } from '../fields.ts';
import { brickPaths, extensions, isScript, marker, proof, walk, zonePaths } from '../place.ts';
import type { Rule } from '../rule.ts';
import { sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';

// value: the three spaces a capability is added to.
export const threeSpaces: readonly string[] = ['machine', 'agent', 'os'];

// value: what an API zone may hold beside its flat surface: its proofs alone.
const surfaceHolds: ReadonlySet<string> = new Set(['__tests__', marker]);

// value: the folders an extension never holds: the custody of a secret, and a chain of steps over what is kept.
const ownersAlone: ReadonlySet<string> = new Set(['vault', 'migrations']);

// value: one name a module exports, and whether it is a function declared under that name.
type Exported = {
    readonly name: string;
    readonly runs: boolean;
};

function exportsAt(statement: ts.Statement): boolean {
    return ts.canHaveModifiers(statement)
        ? (ts.getModifiers(statement) ?? []).some(
              (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
          )
        : false;
}

function reExported(statement: ts.ExportDeclaration): readonly Exported[] {
    const clause = statement.exportClause;
    return clause !== undefined && ts.isNamedExports(clause)
        ? clause.elements.map((element) => ({ name: element.name.text, runs: false }))
        : [{ name: '*', runs: false }];
}

function exportedBy(statement: ts.Statement): readonly Exported[] {
    if (ts.isExportDeclaration(statement)) {
        return reExported(statement);
    }
    if (ts.isExportAssignment(statement)) {
        return [{ name: 'default', runs: false }];
    }
    if (!exportsAt(statement)) {
        return [];
    }
    if (ts.isVariableStatement(statement)) {
        return statement.declarationList.declarations.map((declaration) => ({
            name: declaration.name.getText(),
            runs: false,
        }));
    }
    return declaredBy(statement);
}

function declaredBy(statement: ts.Statement): readonly Exported[] {
    const named =
        ts.isFunctionDeclaration(statement) ||
        ts.isClassDeclaration(statement) ||
        ts.isInterfaceDeclaration(statement) ||
        ts.isTypeAliasDeclaration(statement) ||
        ts.isEnumDeclaration(statement) ||
        ts.isModuleDeclaration(statement) ||
        ts.isImportEqualsDeclaration(statement)
            ? statement.name?.getText()
            : undefined;
    return named === undefined ? [] : [{ name: named, runs: ts.isFunctionDeclaration(statement) }];
}

// value: the name an extension's function goes by, its folder's name in camel case.
function camel(name: string): string {
    return name.replaceAll(/-(?<letter>[a-z0-9])/gu, (_, letter: string) => letter.toUpperCase());
}

// value: the files at the root of an extension that make it: its scripts there, no proof among them.
function rootScripts(tree: Tree, brick: string): readonly string[] {
    return tree.files
        .list(brick)
        .filter((entry) => !entry.folder)
        .map((entry) => `${brick}/${entry.name}`)
        .filter((file) => isScript(file) && !file.endsWith('.d.ts') && !proof(tree, file))
        .toSorted();
}

// invariant: an extension exports one value: the files at its root export one name, a function its `extension.ts`
// declares under the extension's own name, which the engine calls to make it.
export const oneValue: Rule = {
    check(tree) {
        return extensions(tree).flatMap((brick) => {
            const name = camel(brick.slice(brick.lastIndexOf('/') + 1));
            const exported = rootScripts(tree, brick).flatMap((file) =>
                sourceOf(tree, file).statements.flatMap((statement) =>
                    exportedBy(statement).map((one) => ({
                        ...one,
                        made: file === `${brick}/extension.ts`,
                    })),
                ),
            );
            const one = exported.length === 1 ? exported[0] : undefined;
            return one?.name === name && one.runs && one.made
                ? []
                : [
                      `${brick}: exports [${exported.map((each) => each.name).join(' ')}]: an extension exports one value, the function its extension.ts names after it`,
                  ];
        });
    },
    id: 'A-03',
    name: 'an extension exports one value',
    protects:
        'everything an extension adds to a program is the value the one function of its `extension.ts` answers, so one file says what it is',
};

// invariant: an API zone holds its flat surface and its proofs, never a holder of a part.
export const surfaces: Rule = {
    check(tree) {
        return zonePaths(tree).flatMap((path) => {
            const zone = tree.zones.get(path);
            return zone?.api === true
                ? zone.holds
                      .filter((held) => !surfaceHolds.has(held))
                      .map(
                          (held) =>
                              `${path}/zone.yaml: holds ${held}: an API is a surface and holds no holder; what holds a part is the engine's`,
                      )
                : [];
        });
    },
    id: 'A-07',
    name: 'an API is a surface and holds no holder',
    protects:
        "what an extension or a plugin is written against is a value and its types: what refuses, scopes or binds one is the engine's, so the surface cannot grow a second owner",
};

// invariant: no folder of an extension is a vault or a chain of steps: what an extension keeps is a history.
export const custody: Rule = {
    check(tree) {
        return extensions(tree).flatMap((brick) =>
            walk(tree, brick, () => true).flatMap((file) => {
                const folders = file
                    .slice(brick.length + 1)
                    .split('/')
                    .slice(0, -1);
                return folders
                    .filter((folder) => ownersAlone.has(folder))
                    .map(
                        (folder) =>
                            `${file}: an extension keeps nothing only the owner can redo: a folder \`${folder}\` is the engine's`,
                    );
            }),
        );
    },
    id: 'A-08',
    name: 'an extension keeps nothing only the owner can redo',
    protects:
        "a secret, a pairing and a chain of steps are the engine's: what an extension keeps is a history the engine can empty and fill again, so deleting an extension loses nothing of the owner",
};

// invariant: an extension says which of the three spaces it adds a capability to.
export const spaced: Rule = {
    check(tree) {
        return extensions(tree).flatMap((brick) => {
            const space = textOf(parsed(tree.files.read(`${brick}/extension.yaml`))?.space);
            return threeSpaces.includes(space)
                ? []
                : [
                      `${brick}/extension.yaml: space ${JSON.stringify(space)}: an extension says which space it adds a capability to, one of [${threeSpaces.join(' ')}]`,
                  ];
        });
    },
    id: 'D-07',
    name: 'an extension declares its space',
    protects:
        'a reader knows which of the three spaces a feature belongs to from its declaration, and the map shows it',
};

const recordName = /^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$/u;

const engineZone = 'packages/core/engine';

function recordsOf(tree: Tree, declaration: string): readonly string[] {
    const publishes = parsed(tree.files.read(declaration))?.publishes;
    return typeof publishes === 'object' && publishes !== null
        ? listOf(Reflect.get(publishes, 'records'))
        : [];
}

// value: what is wrong with one record a brick keeps, or nothing.
function misplaced(
    tree: Tree,
    brick: string,
    record: string,
    other: string | undefined,
): string | undefined {
    const declaration = `${brick}/${tree.bricks.get(brick)?.declaration ?? ''}`;
    if (!recordName.test(record)) {
        return `${declaration}: keeps the record ${JSON.stringify(record)}, which is not named \`<noun>.<store>\``;
    }
    if (other !== undefined) {
        return `${declaration}: keeps the record ${record}, which ${other} keeps already: a record has one owner`;
    }
    return homeless(tree, brick, record, declaration);
}

// value: what is wrong with where a record of a sound name is kept, or nothing.
function homeless(
    tree: Tree,
    brick: string,
    record: string,
    declaration: string,
): string | undefined {
    const zone = tree.bricks.get(brick)?.zone ?? '';
    const noun = record.slice(0, record.indexOf('.'));
    const name = brick.slice(brick.lastIndexOf('/') + 1);
    if (zone === 'packages/primitives') {
        return noun === name
            ? undefined
            : `${declaration}: keeps the record ${record}: a primitive keeps only a record of its own noun, ${name}`;
    }
    const space = tree.zones.get(zone)?.space ?? '';
    return zone !== engineZone && space === ''
        ? `${declaration}: keeps the record ${record}: a record is kept by a brick of the engine, of a space, or by a primitive of its own noun`
        : undefined;
}

// invariant: a kept record has one owner. A brick of the engine or of a space keeps one, a primitive keeps only a
// record of its own noun, and an extension keeps a history, never a record.
export const recorded: Rule = {
    check(tree) {
        const owner = new Map<string, string>();
        for (const brick of extensions(tree)) {
            const fields = parsed(tree.files.read(`${brick}/extension.yaml`));
            for (const history of listOf(fields?.histories)) {
                owner.set(`${textOf(fields?.extension)}.${history}`, `${brick}, as a history,`);
            }
        }
        const said: string[] = [];
        for (const brick of brickPaths(tree)) {
            const declaration = `${brick}/${tree.bricks.get(brick)?.declaration ?? ''}`;
            for (const record of recordsOf(tree, declaration)) {
                const wrong = misplaced(tree, brick, record, owner.get(record));
                if (wrong !== undefined) {
                    said.push(wrong);
                }
                owner.set(record, brick);
            }
        }
        return said;
    },
    id: 'D-08',
    name: 'a kept record has one owner',
    protects:
        'what only the owner can redo is kept in the memory of the engine under a name one brick declares: a brick of the engine or of a space keeps a record, a primitive keeps only the one of its own noun, on the shelf a program hands it, and an extension keeps a history',
};
