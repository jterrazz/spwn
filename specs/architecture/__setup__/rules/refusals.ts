import { posix } from 'node:path';
import ts from 'typescript';

import { nodesOf, unwrapped } from '../syntax.ts';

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

const makersFiles: ReadonlySet<string> = new Set([
    'core/extension/bind.ts',
    'core/extension/index.ts',
]);

// value: the names a statement imports by value from the API's face or, by its path, from the API's file of the makers
// or its index; none for any other statement.
function fromTheApi(file: string, statement: ts.Statement): readonly ts.ImportSpecifier[] {
    if (
        !ts.isImportDeclaration(statement) ||
        !ts.isStringLiteral(statement.moduleSpecifier) ||
        statement.importClause === undefined ||
        statement.importClause.phaseModifier !== undefined
    ) {
        return [];
    }
    const from = statement.moduleSpecifier.text;
    const reached =
        from === apiFace ||
        (from.startsWith('.') && makersFiles.has(posix.join(posix.dirname(file), from)));
    const bindings = statement.importClause.namedBindings;
    return reached && bindings !== undefined && ts.isNamedImports(bindings)
        ? bindings.elements.filter((element) => !element.isTypeOnly)
        : [];
}

// value: the names a file gives the API's `defineCall`, imported by value from the API.
function makersOf(file: string, source: ts.SourceFile): ReadonlySet<string> {
    return new Set(
        source.statements
            .flatMap((statement) => fromTheApi(file, statement))
            .filter((element) => (element.propertyName ?? element.name).text === 'defineCall')
            .map((element) => element.name.text),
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
function isCommand(
    fields: ts.Node,
    makers: ReadonlySet<string>,
    commands: ReadonlySet<string>,
): boolean {
    const at = holder(fields);
    if (named(at, 'command')) {
        return isCall(at.parent, makers);
    }
    return ts.isVariableDeclaration(at) && ts.isIdentifier(at.name) && commands.has(at.name.text);
}

// value: whether a literal of a file is an item of a call's `refuses`, the place the API declares a call's refusals.
export function refusalsOf(file: string, source: ts.SourceFile): (node: ts.Node) => boolean {
    const makers = makersOf(file, source);
    const commands = commandsNamed(source, makers);
    return (node) => {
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
    };
}
