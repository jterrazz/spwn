import ts from 'typescript';

import { api, isScript, kernel, walk } from '../place.ts';
import type { Rule } from '../rule.ts';
import { nodesOf, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';

// value: the brick of the kernel that writes a page, the file that lists its blocks, and the API's file that reads them.
const pageBrick = `${kernel}/page`;
const writtenFile = `${pageBrick}/block.ts`;
const readFile = `${api}/blocks.ts`;

// value: the kinds of block the kernel writes: the texts of its list `kinds`, the one list every face draws from.
function written(tree: Tree): readonly string[] {
    if (tree.files.read(writtenFile) === undefined) {
        return [];
    }
    return nodesOf(sourceOf(tree, writtenFile)).flatMap((node) =>
        ts.isVariableDeclaration(node) &&
        ts.isIdentifier(node.name) &&
        node.name.text === 'kinds' &&
        node.initializer !== undefined &&
        ts.isArrayLiteralExpression(node.initializer)
            ? node.initializer.elements.flatMap((element) =>
                  ts.isStringLiteral(element) ? [element.text] : [],
              )
            : [],
    );
}

// value: the word a shape of the API's `Block` says under its `kind`.
function kindOf(shape: ts.TypeNode): readonly string[] {
    if (!ts.isTypeLiteralNode(shape)) {
        return [];
    }
    return shape.members.flatMap((member) =>
        ts.isPropertySignature(member) &&
        ts.isIdentifier(member.name) &&
        member.name.text === 'kind' &&
        member.type !== undefined &&
        ts.isLiteralTypeNode(member.type) &&
        ts.isStringLiteral(member.type.literal)
            ? [member.type.literal.text]
            : [],
    );
}

// value: the kinds of block the API reads: the word each shape of its `Block` says.
function read(tree: Tree): readonly string[] {
    if (tree.files.read(readFile) === undefined) {
        return [];
    }
    return nodesOf(sourceOf(tree, readFile)).flatMap((node) => {
        if (!ts.isTypeAliasDeclaration(node) || node.name.text !== 'Block') {
            return [];
        }
        return ts.isUnionTypeNode(node.type) ? node.type.types.flatMap(kindOf) : kindOf(node.type);
    });
}

// value: the shapes of a page a face imports and never declares.
const ownShape =
    /^export type (?<own>Block|PageDocument|Cell|Action|PageRead|Navigation|NavigationEntry|NavigationGroup|NavigationPlace|NavigationInbox|NavigationNote|NavigationUnread|NavigationBack|NavigationWaiting) =/gmu;

// value: the files of the program's faces, every script under its folder as the oracle walked `app`.
function drawing(tree: Tree): readonly string[] {
    return [...tree.bricks.values()]
        .filter((brick) => brick.declaration === 'program.yaml')
        .flatMap((brick) => walk(tree, brick.path, isScript));
}

// value: the command line's terminal, whose own `Block` and `Cell` are cells of a table drawn in a terminal and no
// page's (the P-03 row of `specs/port/divergences.md`).
const terminal = 'app/cli/presentation/ui/view.ts';

function terminals(file: string, own: string): boolean {
    return file === terminal && (own === 'Block' || own === 'Cell');
}

function distinct(words: readonly string[]): readonly string[] {
    return [...new Set(words)].toSorted();
}

// invariant: the blocks of a page are one list: each kind the kernel writes is a kind the API reads, and the reverse,
// and no face declares a block, a cell, an action, a document, a read of a page or a tree of its own: it imports them,
// so what a face needs is added to the kernel first, or it is not drawn.
export const blocked: Rule = {
    check(tree) {
        const writes = distinct(written(tree));
        const reads = distinct(read(tree));
        return [
            ...writes
                .filter((kind) => !reads.includes(kind))
                .map(
                    (kind) =>
                        `${readFile}: reads no block \`${kind}\`, which ${pageBrick} writes: the blocks are one list in the kernel and the API`,
                ),
            ...reads
                .filter((kind) => !writes.includes(kind))
                .map(
                    (kind) =>
                        `${readFile}: reads the block \`${kind}\`, which ${pageBrick} does not write: the blocks are one list in the kernel and the API`,
                ),
            ...drawing(tree).flatMap((file) =>
                [...(tree.files.read(file) ?? '').matchAll(ownShape)]
                    .map(({ groups }) => groups?.own ?? '')
                    .filter((own) => !terminals(file, own))
                    .map(
                        (own) =>
                            `${file}: declares a \`${own}\` of its own: a face imports it from the API, and what it needs is added to ${pageBrick} first`,
                    ),
            ),
        ];
    },
    id: 'P-03',
    name: 'the blocks of a page are one list',
    protects:
        'the desktop app draws what the kernel writes and nothing else: each kind of block is written by `core/kernel/page`, read by the API under the same word, and declared by no face, which declares no document, no read of a page and no tree of its own either',
};
