import ts from 'typescript';

import { api, isScript, kernel, proof, walk } from '../place.ts';
import type { Rule } from '../rule.ts';
import { nodesOf, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';

const pageBrick = `${kernel}/page`;
const treeFile = `${pageBrick}/navigation.ts`;
const readFile = `${api}/navigation.ts`;

// value: each shape of the tree, by the name the kernel writes it under and the name the API reads it under; the
// button of an unread group is the kernel's `Button`, which the API reads as its `Action` (QA-FIX-8 ruling).
const treeShapes: readonly (readonly [string, string])[] = [
    ['Button', 'Action'],
    ['Note', 'NavigationNote'],
    ['Entry', 'NavigationEntry'],
    ['Unread', 'NavigationUnread'],
    ['Group', 'NavigationGroup'],
    ['Back', 'NavigationBack'],
    ['Place', 'NavigationPlace'],
    ['Inbox', 'NavigationInbox'],
    ['Waiting', 'NavigationWaiting'],
    ['Navigation', 'Navigation'],
    ['Line', 'PageLine'],
    ['Listed', 'ListedPage'],
];

// value: the three spaces a tree is drawn for, which a `Record` of the spaces reads each.
const threeSpaces = ['agent', 'machine', 'os'];

// value: one key of a shape: whether it may be left out, and its type in the API's words.
type Key = { readonly is: string; readonly optional: boolean };

// value: a type as the API says it: no `readonly`, no `undefined` beside it, and each shape of the tree under the
// name the API reads it under.
function typeOf(written: string): string {
    const words = written
        .replaceAll('readonly ', '')
        .split('|')
        .map((part) => part.trim())
        .filter((part) => part !== 'undefined' && part !== '')
        .join(' | ');
    let named = words;
    for (const [writes, reads] of treeShapes) {
        named = named.replaceAll(new RegExp(`\\b${writes}\\b`, 'gu'), reads);
    }
    return named;
}

function literalKeys(shape: ts.TypeLiteralNode, keys: Map<string, Key>): void {
    for (const member of shape.members) {
        if (
            ts.isPropertySignature(member) &&
            ts.isIdentifier(member.name) &&
            member.type !== undefined
        ) {
            keys.set(member.name.text, {
                is: typeOf(member.type.getText()),
                optional: member.questionToken !== undefined,
            });
        }
    }
}

function referenceKeys(shape: ts.TypeReferenceNode, keys: Map<string, Key>): void {
    const [first, second] = shape.typeArguments ?? [];
    const name = ts.isIdentifier(shape.typeName) ? shape.typeName.text : '';
    if (name === 'Readonly' && first !== undefined) {
        keysOfShape(first, keys);
    } else if (name === 'Record' && second !== undefined) {
        for (const space of threeSpaces) {
            keys.set(space, { is: typeOf(second.getText()), optional: false });
        }
    }
}

function keysOfShape(shape: ts.TypeNode, keys: Map<string, Key>): void {
    if (ts.isTypeLiteralNode(shape)) {
        literalKeys(shape, keys);
    } else if (ts.isIntersectionTypeNode(shape)) {
        for (const part of shape.types) {
            keysOfShape(part, keys);
        }
    } else if (ts.isTypeReferenceNode(shape)) {
        referenceKeys(shape, keys);
    }
}

// value: the keys of the shape of the given name in the given files, or none when no file declares it.
function shapeOf(
    tree: Tree,
    files: readonly string[],
    name: string,
): ReadonlyMap<string, Key> | undefined {
    for (const file of files) {
        for (const node of nodesOf(sourceOf(tree, file))) {
            if (ts.isTypeAliasDeclaration(node) && node.name.text === name) {
                const keys = new Map<string, Key>();
                keysOfShape(node.type, keys);
                return keys;
            }
        }
    }
    return undefined;
}

function said(key: Key): string {
    return `${key.is}${key.optional ? ' (may be left out)' : ''}`;
}

function shapeApart(
    writes: ReadonlyMap<string, Key>,
    reads: ReadonlyMap<string, Key>,
    [kernelName, apiName]: readonly [string, string],
): readonly string[] {
    const written = [...writes.keys()].toSorted();
    const read = [...reads.keys()].toSorted();
    if (written.join(' ') !== read.join(' ')) {
        return [
            `${readFile}: \`${apiName}\` reads the keys [${read.join(' ')}], and \`${kernelName}\` of ${pageBrick} writes [${written.join(' ')}]: the tree is one shape in the kernel and the API`,
        ];
    }
    return written.flatMap((name) => {
        const write = writes.get(name);
        const reading = reads.get(name);
        return write === undefined ||
            reading === undefined ||
            (write.is === reading.is && write.optional === reading.optional)
            ? []
            : [
                  `${readFile}: \`${apiName}\` reads \`${name}\` as ${said(reading)}, and \`${kernelName}\` of ${pageBrick} writes it as ${said(write)}: the tree is one shape in the kernel and the API`,
              ];
    });
}

// invariant: the tree is one shape in the kernel and the API: each shape of it (a note, an entry, a group and why it
// was not read, a place and its way back, the inbox, what waits, the navigation, a page as it is listed and the line
// it reads) is written by the kernel and read by the API under the same keys, each left out on one side exactly when
// it may be on the other, and of the same type, so a face draws the tree the engine answered.
export const treed: Rule = {
    check(tree) {
        const reading = walk(tree, api, isScript).filter((file) => !proof(tree, file));
        return treeShapes.flatMap((shape) => {
            const writes = shapeOf(tree, [treeFile], shape[0]);
            const reads = shapeOf(tree, reading, shape[1]);
            if (writes === undefined && reads === undefined) {
                return [];
            }
            return shapeApart(writes ?? new Map(), reads ?? new Map(), shape);
        });
    },
    id: 'P-04',
    name: 'the tree is one shape in the kernel and the API',
    protects:
        'a face draws the tree the engine answered: each shape of the tree is written by `core/kernel/page` and read by the API under the same keys, each optional on both sides or on neither and of one type, so a key one side changes is changed on the other in the same change',
};
