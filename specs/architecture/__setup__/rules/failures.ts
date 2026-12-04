import { posix } from 'node:path';

import ts from 'typescript';

import { fieldOf, listOf, parsed } from '../fields.ts';
import { brickOf } from '../place.ts';
import type { Rule } from '../rule.ts';
import { lineOf, nodesOf, productFiles, sourceOf, unwrapped } from '../syntax.ts';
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
    return node !== undefined &&
        (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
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
    const fields = parsed(tree.files.read(`${brick}/${declaration}`));
    const calls = listOf(fieldOf(fields?.publishes, 'calls'));
    const nouns = [`${tree.bricks.get(brick)?.name ?? ''}.`];
    for (const call of calls) {
        const at = call.indexOf('.');
        if (at !== -1 && !nouns.includes(`${call.slice(0, at)}.`)) {
            nouns.push(`${call.slice(0, at)}.`);
        }
    }
    return nouns;
}

// value: the kernel's owner list, `core/kernel/failure/owners.ts`: the nouns of the codes the wire carried before
// the port, each with the folder of the unit that says them (PLAN-TS amendment 119 (b)), as `{ <noun>: '<folder>' }`.
export const ownersFile = 'core/kernel/failure/owners.ts';

// invariant: the owner list holds the nouns of the wire's codes amendment 119 (b) names, and no other: a noun it would
// add owns another unit's codes, a baseline that only rises.
const wireNouns: ReadonlySet<string> = new Set(['engine.', 'keychain.']);

type Owner = { readonly folder: string; readonly line: number; readonly noun: string };

function ownersOf(tree: Tree): readonly Owner[] {
    const owners: Owner[] = [];
    for (const node of nodesOf(sourceOf(tree, ownersFile))) {
        if (
            ts.isVariableDeclaration(node) &&
            ts.isIdentifier(node.name) &&
            node.name.text === 'owners' &&
            node.initializer !== undefined
        ) {
            const list = unwrapped(node.initializer);
            if (!ts.isObjectLiteralExpression(list)) {
                continue;
            }
            for (const property of list.properties) {
                if (
                    ts.isPropertyAssignment(property) &&
                    (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))
                ) {
                    owners.push({
                        folder: textOfNode(unwrapped(property.initializer)),
                        line: lineOf(property),
                        noun: `${property.name.text}.`,
                    });
                }
            }
        }
    }
    return owners;
}

function widened(owners: readonly Owner[]): readonly string[] {
    return owners
        .filter((owner) => !wireNouns.has(owner.noun))
        .map(
            (owner) =>
                `${ownersFile}:${String(owner.line)}: the owner list gives the noun \`${owner.noun}\` to ${owner.folder}: it holds the wire's \`engine.\` and \`keychain.\` alone`,
        );
}

// value: the nouns the kernel's owner list gives the folders a file is in, of the wire's alone.
function listedFor(owners: readonly Owner[], file: string): readonly string[] {
    return owners
        .filter(
            (owner) =>
                wireNouns.has(owner.noun) &&
                owner.folder !== '' &&
                file.startsWith(`${owner.folder}/`),
        )
        .map((owner) => owner.noun);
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

// invariant: a code opens with the name of the unit that declares it, with the noun of a call it publishes, or with
// a noun of the wire's the kernel's owner list gives the folder it is declared in, and its sentence and its repair are
// written; the owner list names no other noun.
export const owned: Rule = {
    check(tree) {
        const owners = ownersOf(tree);
        const modes = productFiles(tree).flatMap((file) => {
            const brick = brickOf(tree, file);
            if ((tree.bricks.get(brick)?.name ?? '') === '') {
                return [];
            }
            const nouns = [...nounsOf(tree, brick), ...listedFor(owners, file)];
            return modesOf(tree, file).flatMap((mode) => {
                const wrong = ownedMode(mode, nouns);
                return wrong === undefined ? [] : [wrong];
            });
        });
        return [...widened(owners), ...modes];
    },
    id: 'E-01',
    name: "a failure is its unit's own and says its repair",
    protects:
        "a code opens with the name of the unit that declares it, or with the noun of the calls it publishes, which the API holds a part's codes to, and its sentence and its repair are written: a person who meets the failure knows whose it is and what to do",
};

// value: a code an item of a call's `refuses` names, which the extension API declares a call's refusals by: a place
// the code is declared, as the oracle's API took the modes themselves (PLAN-TS amendment 119 (b)). The `refuses` is a
// field of the call's command alone, never of another object.
function holder(node: ts.Node): ts.Node {
    let at = node.parent;
    while (
        ts.isAsExpression(at) ||
        ts.isSatisfiesExpression(at) ||
        ts.isParenthesizedExpression(at)
    ) {
        at = at.parent;
    }
    return at;
}

function named(field: ts.Node, key: string): field is ts.PropertyAssignment {
    return (
        ts.isPropertyAssignment(field) &&
        (ts.isIdentifier(field.name) || ts.isStringLiteral(field.name)) &&
        field.name.text === key
    );
}

const apiFace = '@spwn/core/extension';

const makersFiles: ReadonlySet<string> = new Set(['core/extension/bind.ts', 'core/extension/index.ts']);

// value: the names a file gives the API's `defineCall`, imported by value from the API's face or, by its path, from
// the API's file of the makers or its index.
function makersOf(file: string, source: ts.SourceFile): ReadonlySet<string> {
    const names = new Set<string>();
    for (const statement of source.statements) {
        if (
            !ts.isImportDeclaration(statement) ||
            !ts.isStringLiteral(statement.moduleSpecifier) ||
            statement.importClause === undefined ||
            statement.importClause.isTypeOnly
        ) {
            continue;
        }
        const from = statement.moduleSpecifier.text;
        const reached =
            from === apiFace ||
            (from.startsWith('.') && makersFiles.has(posix.join(posix.dirname(file), from)));
        const bindings = statement.importClause.namedBindings;
        if (!reached || bindings === undefined || !ts.isNamedImports(bindings)) {
            continue;
        }
        for (const element of bindings.elements) {
            if (!element.isTypeOnly && (element.propertyName ?? element.name).text === 'defineCall') {
                names.add(element.name.text);
            }
        }
    }
    return names;
}

// value: an object the API's `defineCall` is handed, as written or under `as`, `satisfies` or parentheses.
function isCall(fields: ts.Node, makers: ReadonlySet<string>): boolean {
    const at = holder(fields);
    return (
        ts.isCallExpression(at) &&
        ts.isIdentifier(at.expression) &&
        makers.has(at.expression.text) &&
        at.arguments.length === 1 &&
        at.arguments[0] !== undefined &&
        unwrappedAll(at.arguments[0]) === fields
    );
}

function unwrappedAll(node: ts.Expression): ts.Expression {
    let at = node;
    while (
        ts.isAsExpression(at) ||
        ts.isSatisfiesExpression(at) ||
        ts.isParenthesizedExpression(at)
    ) {
        at = at.expression;
    }
    return at;
}

// value: the names a call the API makes is handed as its command, `command: <name>` or `command` alone, which name
// the commands the file declares beside its calls.
function commandsNamed(source: ts.SourceFile, makers: ReadonlySet<string>): ReadonlySet<string> {
    const names = new Set<string>();
    for (const node of nodesOf(source)) {
        if (named(node, 'command') && isCall(node.parent, makers)) {
            const value = unwrapped(node.initializer);
            if (ts.isIdentifier(value)) {
                names.add(value.text);
            }
        } else if (
            ts.isShorthandPropertyAssignment(node) &&
            node.name.text === 'command' &&
            isCall(node.parent, makers)
        ) {
            names.add('command');
        }
    }
    return names;
}

// value: an object that is a call's command: the value of the `command` of an object the API's `defineCall` is
// handed, or a command the file names and hands such a call so.
function isCommand(fields: ts.Node, makers: ReadonlySet<string>, commands: ReadonlySet<string>): boolean {
    const at = holder(fields);
    if (named(at, 'command')) {
        return isCall(at.parent, makers);
    }
    return ts.isVariableDeclaration(at) && ts.isIdentifier(at.name) && commands.has(at.name.text);
}

function refused(node: ts.Node, makers: ReadonlySet<string>, commands: ReadonlySet<string>): boolean {
    const list = holder(node);
    if (!ts.isArrayLiteralExpression(list)) {
        return false;
    }
    const field = holder(list);
    return (
        named(field, 'refuses') &&
        ts.isObjectLiteralExpression(field.parent) &&
        isCommand(field.parent, makers, commands)
    );
}

// invariant: a code names one failure: two modes never share one, and no text of the code that ships spells it
// outside its declaration and the `refuses` of a call, which declares the call's refusals.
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
            const source = sourceOf(tree, file);
            const makers = makersOf(file, source);
            const commands = commandsNamed(source, makers);
            for (const node of nodesOf(source)) {
                const text = textOfNode(node);
                if (
                    text !== '' &&
                    !declarations.has(node) &&
                    !refused(node, makers, commands) &&
                    declared.has(text)
                ) {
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
