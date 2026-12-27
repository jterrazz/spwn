import ts from 'typescript';

import { factsOf } from '../graph.ts';
import { literal } from '../member.ts';
import type { Rule } from '../rule.ts';
import { importsOf, lineOf, nodesOf, productFiles, shadowed, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';

// value: the programs of the system a run of Spwn's own opens with, each where macOS and Debian both keep it, or macOS
// alone for the last two.
const paths: Readonly<Record<string, string>> = {
    curl: '/usr/bin/curl',
    defaults: '/usr/bin/defaults',
    du: '/usr/bin/du',
    killall: '/usr/bin/killall',
    nc: '/usr/bin/nc',
};

// value: the folders whose runs are Spwn's own. A plugin of the store is a script of a plugin, which keeps the
// person's PATH.
const owns = ['packages/core/', 'packages/extensions/'];

// value: the lines of a script that set its folders to the system's, by the names a file imports them under.
const settling = new Set(['ownPath', 'prelude']);

// value: a program as a script opens a run with it. A failure says « curl » and why in a template of its own, so that
// one is a run only before its options.
const spoken = new RegExp(
    `(?:^|[;&|({\\n]|\\bif !?)[ ]*(${Object.keys(paths).join('|')}) (?<!curl (?!-))`,
    'u',
);

function finding(file: string, node: ts.Node, program: string): string {
    return `${file}: line ${String(lineOf(node))} runs ${program} by its name, so a program of that name on the person's PATH would answer in its place: name ${paths[program] ?? program}`;
}

// value: the word a list or a run of a machine opens with.
function opening(node: ts.Node): ts.Expression | undefined {
    if (ts.isArrayLiteralExpression(node)) {
        return node.elements[0];
    }
    return ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === 'run'
        ? node.arguments[1]
        : undefined;
}

function scripted(node: ts.Node): string {
    return ts.isStringLiteralLike(node) ||
        ts.isTemplateHead(node) ||
        ts.isTemplateMiddle(node) ||
        ts.isTemplateTail(node)
        ? node.text
        : '';
}

// value: the whole expression that holds a piece of a script: the list, the template or the call it is written in.
function whole(node: ts.Node): ts.Node {
    let top = node;
    while (ts.isTemplateSpan(top.parent) || ts.isExpression(top.parent)) {
        top = top.parent;
    }
    return top;
}

// value: whether an expression says one of the lines that set the folders, by a name and never in its words.
const sets = (node: ts.Node): boolean =>
    (ts.isIdentifier(node) && settling.has(node.text)) || ts.forEachChild(node, sets) === true;

// value: the name a file gives what holds a node: its constant or its function.
function holder(node: ts.Node): string | undefined {
    for (let up = node; !ts.isSourceFile(up); up = up.parent) {
        if (
            (ts.isVariableDeclaration(up) || ts.isFunctionDeclaration(up)) &&
            up.name !== undefined &&
            ts.isIdentifier(up.name)
        ) {
            return up.name.text;
        }
    }
    return undefined;
}

// value: where a file uses what a module names so: neither a name it gives, nor one of its own that hides it.
function usesOf(source: ts.SourceFile, name: string): readonly ts.Node[] {
    return nodesOf(source)
        .filter((node) => ts.isIdentifier(node) && node.text === name && !shadowed(node))
        .filter(
            ({ parent }) =>
                !ts.isExportSpecifier(parent) &&
                !ts.isImportSpecifier(parent) &&
                !('name' in parent && !ts.isShorthandPropertyAssignment(parent)),
        );
}

const takersOf = (tree: Tree, file: string): readonly string[] =>
    productFiles(tree).filter((one) =>
        factsOf(tree, one).edges.some(
            ({ kind, target }) =>
                kind !== 'type' && target.kind === 'local' && target.path === file,
        ),
    );

// value: whether a piece of a script runs in the system's folders: the script it is written in sets them, or each
// script that takes it by its name does. A name in a comment, an import or another script sets nothing here.
function isSettled(tree: Tree, node: ts.Node, met: readonly string[] = []): boolean {
    if (sets(whole(node))) {
        return true;
    }
    const file = node.getSourceFile().fileName;
    const name = holder(node);
    if (name === undefined || met.includes(`${file} ${name}`)) {
        return false;
    }
    const takers = takersOf(tree, file)
        .map((one) => sourceOf(tree, one))
        .filter((one) => importsOf(one).has(name));
    const uses = [node.getSourceFile(), ...takers].flatMap((one) => usesOf(one, name));
    return (
        uses.length > 0 && uses.every((one) => isSettled(tree, one, [...met, `${file} ${name}`]))
    );
}

function runs(tree: Tree, file: string): readonly string[] {
    const source = sourceOf(tree, file);
    return nodesOf(source).flatMap((node) => {
        const word = literal(opening(node)) ?? '';
        if (Object.hasOwn(paths, word)) {
            return [finding(file, node, word)];
        }
        const said = spoken.exec(scripted(node))?.[1];
        return said === undefined || isSettled(tree, node) ? [] : [finding(file, node, said)];
    });
}

// invariant: a run of Spwn's own names a program of the system by its path, or in a script whose first line sets its
// folders to the system's, so no program of the same name a person keeps first on their PATH answers in its place.
export const systemNamed: Rule = {
    check: (tree) =>
        productFiles(tree)
            .filter((file) => owns.some((folder) => file.startsWith(folder)))
            .flatMap((file) => runs(tree, file)),
    id: 'W-06',
    name: 'a program of the system is named by its path',
    protects:
        "a check, a size, a macOS default and a restart answer from the system's own `curl`, `nc`, `du`, `defaults` and `killall`: a program of the same name a person keeps first on their PATH never answers in its place",
};
