import ts from 'typescript';

import { literal } from '../member.ts';
import type { Rule } from '../rule.ts';
import { lineOf, nodesOf, productFiles, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';

// value: the word of root, written in two parts: the rule that refuses it is no place to spell it; every spelling of a
// way to root, the word itself, the two other programs that run as root, and the question of osascript that reaches it.
const rootWord = ['su', 'do'].join('');
const rootSpelled = new RegExp(
    `(?:^|[^A-Za-z0-9_-])(?:${rootWord}|${['do', 'as'].join('')}|${['pk', 'exec'].join('')})(?:$|[^A-Za-z0-9_-])|with administrator privileges`,
    'u',
);

// value: the folder of the one port of root, whose files right in it alone spell root to run it.
const port = 'packages/core/engine/system/internal/application/root';

// value: the keys whose words tell the owner the line to type, or describe a thing, and the key a word of a closed
// list names its value by, beside the words that say it.
const told = new Set([
    'doc',
    'example',
    'help',
    'name',
    'protects',
    'purpose',
    'repair',
    'says',
    'summary',
    'when',
]);

function ported(file: string): boolean {
    return file.startsWith(`${port}/`) && !file.slice(port.length + 1).includes('/');
}

function keyOf(property: ts.PropertyAssignment): string {
    const { name } = property;
    return ts.isIdentifier(name) || ts.isStringLiteralLike(name) ? name.text : '';
}

// value: whether a word of a closed list holds the text: a `value` beside the `says` that names it.
function aWord(property: ts.PropertyAssignment): boolean {
    return (
        keyOf(property) === 'value' &&
        property.parent.properties.some(
            (other) => ts.isPropertyAssignment(other) && keyOf(other) === 'says',
        )
    );
}

// invariant: a text tells the owner when the expression it is part of, through concatenations, templates and `as
// const`, is the value of a key that tells, or the value of a word of a closed list.
function tells(node: ts.Node): boolean {
    for (let up = node.parent; !ts.isSourceFile(up); up = up.parent) {
        if (
            ts.isBinaryExpression(up) ||
            ts.isParenthesizedExpression(up) ||
            ts.isTemplateExpression(up) ||
            ts.isTemplateSpan(up) ||
            ts.isAsExpression(up)
        ) {
            continue;
        }
        return ts.isPropertyAssignment(up) && (told.has(keyOf(up)) || aWord(up));
    }
    return false;
}

function typed(node: ts.Node): boolean {
    for (let up = node.parent; !ts.isSourceFile(up); up = up.parent) {
        if (ts.isTypeNode(up)) {
            return true;
        }
    }
    return false;
}

// value: a part of a template whose expression is no text, said as a mark no word of root holds, so the parts either
// side of it are never read as one word.
const unread = '\n';

function templated(node: ts.TemplateExpression): string {
    return [
        node.head.text,
        ...node.templateSpans.map(
            (span) => `${joined(span.expression) ?? unread}${span.literal.text}`,
        ),
    ].join('');
}

// value: a list of texts joined by a text, `['su', 'do'].join('')`, read whole.
function listJoined(node: ts.CallExpression): string | undefined {
    const callee = node.expression;
    if (
        !ts.isPropertyAccessExpression(callee) ||
        callee.name.text !== 'join' ||
        !ts.isArrayLiteralExpression(callee.expression) ||
        node.arguments.length > 1
    ) {
        return undefined;
    }
    const [between] = node.arguments;
    const glue = between === undefined ? ',' : joined(between);
    const parts = callee.expression.elements.map((element) => joined(element));
    return glue === undefined || parts.some((part) => part === undefined)
        ? undefined
        : parts.join(glue);
}

function joined(node: ts.Expression): string | undefined {
    if (ts.isParenthesizedExpression(node)) {
        return joined(node.expression);
    }
    if (ts.isTemplateExpression(node)) {
        return templated(node);
    }
    if (ts.isCallExpression(node)) {
        return listJoined(node);
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
        const left = joined(node.left);
        const right = joined(node.right);
        return left === undefined || right === undefined ? undefined : left + right;
    }
    return literal(node);
}

// value: each text of a file with the node it is said at: a literal, a part of a template, and whole a sum of literals,
// a template and a list of literals joined.
function texts(source: ts.SourceFile): readonly (readonly [ts.Node, string])[] {
    return nodesOf(source).flatMap((node): readonly (readonly [ts.Node, string])[] => {
        if (
            (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) ||
            ts.isTemplateExpression(node) ||
            ts.isCallExpression(node)
        ) {
            const whole = joined(node);
            return whole === undefined ? [] : [[node, whole]];
        }
        if (
            ts.isStringLiteralLike(node) ||
            ts.isTemplateHead(node) ||
            ts.isTemplateMiddle(node) ||
            ts.isTemplateTail(node)
        ) {
            return [[node, node.text]];
        }
        return [];
    });
}

function spelled(tree: Tree, file: string): readonly string[] {
    const lines = new Set<number>();
    for (const [node, text] of texts(sourceOf(tree, file))) {
        if (rootSpelled.test(text) && !typed(node) && !tells(node)) {
            lines.add(lineOf(node));
        }
    }
    return [...lines].map(
        (line) =>
            `${file}: line ${String(line)} spells a way to root outside the one port: a run as root goes through the root port of packages/core/engine/system, whose files alone spell it; the owner is told a line in a repair or a summary`,
    );
}

// invariant: a run as root goes through the one port of packages/core/engine/system; the files right in its folder alone spell
// a way to root, and anywhere else in the product a text that spells one is refused, but in the words that tell the
// owner the line to type, the word of the manifest that names the need, or a type.
export const unprivileged: Rule = {
    check: (tree) =>
        productFiles(tree)
            .filter((file) => !ported(file))
            .flatMap((file) => spelled(tree, file)),
    id: 'W-01',
    name: 'root is reached through one port',
    protects:
        'a run as root goes through the root port of `packages/core/engine/system`: `sudo -n` in a guest Spwn made, one authorization per plan on a host; its files alone spell sudo, or another way to root, and anywhere else it is refused, but in a repair or a summary that tells the owner the line to type',
};

// value: the names of the transport library that are the code of an ssh agent; the folder that alone speaks to one;
// the variable of the owner's own agent, written in parts.
const agents = new Set([
    'AgentProtocol',
    'BaseAgent',
    'CygwinAgent',
    'OpenSSHAgent',
    'PageantAgent',
    'createAgent',
]);
const library = 'ssh2';
const agentOwner = 'packages/core/engine/link/';
const agentVariable = ['SSH', 'AUTH', 'SOCK'].join('_');

function fromLibrary(source: ts.SourceFile): ReadonlySet<string> {
    const names = new Set<string>();
    for (const statement of source.statements) {
        if (!ts.isImportDeclaration(statement) || literal(statement.moduleSpecifier) !== library) {
            continue;
        }
        const bound = statement.importClause?.namedBindings;
        if (bound !== undefined && ts.isNamespaceImport(bound)) {
            names.add(`${bound.name.text}.`);
        }
        if (bound !== undefined && ts.isNamedImports(bound)) {
            for (const element of bound.elements) {
                names.add((element.propertyName ?? element.name).text);
            }
        }
    }
    return names;
}

function agentNames(source: ts.SourceFile): readonly string[] {
    const imported = fromLibrary(source);
    const named = [...imported].filter((name) => agents.has(name));
    const reached = nodesOf(source).flatMap((node) =>
        ts.isPropertyAccessExpression(node) &&
        ts.isIdentifier(node.expression) &&
        imported.has(`${node.expression.text}.`) &&
        agents.has(node.name.text)
            ? [node.name.text]
            : [],
    );
    return [...new Set([...named, ...reached])];
}

function agentSaid(tree: Tree, file: string): readonly string[] {
    const said: string[] = [];
    if (!file.startsWith(agentOwner)) {
        said.push(
            ...agentNames(sourceOf(tree, file)).map(
                (name) =>
                    `${file}: imports ${name} of ${library}, the code of an ssh agent: only ${agentOwner} speaks to one, and holds the device key alone`,
            ),
        );
    }
    if ((tree.files.read(file) ?? '').includes(agentVariable)) {
        said.push(
            `${file}: names ${agentVariable}: the program's own agent never reaches the owner's, and nothing hands his variable on`,
        );
    }
    return said;
}

// invariant: the one agent the program serves holds this Mac's device key and signs a login to a pinned guest alone:
// only the link reaches the code of an ssh agent, and no file of the product names the variable of the owner's own,
// so nothing relays it or offers another key.
export const agentless: Rule = {
    check: (tree) => productFiles(tree).flatMap((file) => agentSaid(tree, file)),
    id: 'W-04',
    name: 'an ssh agent is spoken to by the link alone',
    protects:
        "the one agent the program serves holds this Mac's device key and signs a login to a pinned guest alone: only `packages/core/engine/link` imports the code of an ssh agent, and no code names `SSH_AUTH_SOCK`, so nothing relays the owner's own agent or offers another key",
};
