import ts from 'typescript';

import { fieldOf, parsed, textOf } from '../fields.ts';
import { api, brickPaths, isScript, kernel, proof, walk } from '../place.ts';
import type { Rule } from '../rule.ts';
import { nodesOf, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';

const pageBrick = `${kernel}/page`;
const readFile = `${api}/values.ts`;

// value: the words of the union a type of the given name says, over every script of a folder but its proofs, sorted
// and each once.
export function unionOf(tree: Tree, folder: string, name: string): readonly string[] {
    const words = walk(tree, folder, isScript)
        .filter((file) => !proof(tree, file))
        .flatMap((file) =>
            nodesOf(sourceOf(tree, file)).flatMap((node) => {
                if (!ts.isTypeAliasDeclaration(node) || node.name.text !== name) {
                    return [];
                }
                const shapes = ts.isUnionTypeNode(node.type) ? node.type.types : [node.type];
                return shapes.flatMap((shape) =>
                    ts.isLiteralTypeNode(shape) && ts.isStringLiteral(shape.literal)
                        ? [shape.literal.text]
                        : [],
                );
            }),
        );
    return [...new Set(words)].toSorted();
}

// value: the pages an extension's manifest gives, each as its fields.
export function pagesOf(tree: Tree, brick: string): readonly Readonly<Record<string, unknown>>[] {
    const pages = fieldOf(parsed(tree.files.read(`${brick}/extension.yaml`)), 'pages');
    return Array.isArray(pages)
        ? pages.map((page: unknown) =>
              typeof page === 'object' && page !== null ? { ...page } : {},
          )
        : [];
}

function orderOf(page: Readonly<Record<string, unknown>>): number {
    return typeof page.order === 'number' ? page.order : 0;
}

function iconsApart(drawn: readonly string[], read: readonly string[]): readonly string[] {
    return [
        ...drawn
            .filter((icon) => !read.includes(icon))
            .map(
                (icon) =>
                    `${readFile}: reads no icon \`${icon}\`, which ${pageBrick} draws: the icons are one list in the kernel and the API`,
            ),
        ...read
            .filter((icon) => !drawn.includes(icon))
            .map(
                (icon) =>
                    `${readFile}: reads the icon \`${icon}\`, which ${pageBrick} does not draw: the icons are one list in the kernel and the API`,
            ),
    ];
}

function shown(
    page: Readonly<Record<string, unknown>>,
    drawn: readonly string[],
    at: string,
): string | undefined {
    const id = textOf(page.id);
    if (textOf(page.title) === '') {
        return `${at}: the page ${id} says no title: the tree lists a page by its title`;
    }
    if (!drawn.includes(textOf(page.icon))) {
        return `${at}: the page ${id} says the icon "${textOf(page.icon)}", which is none of [${drawn.join(' ')}]`;
    }
    return orderOf(page) < 1
        ? `${at}: the page ${id} says no order: a page says its place in the tree, from 1`
        : undefined;
}

// invariant: a face draws every extension apart and names none: the icons are one list in the kernel and the API, and
// every page an extension gives or will give says one of them and its place in the tree, a number from 1 that no
// other page of its space says.
export const iconed: Rule = {
    check(tree) {
        const drawn = unionOf(tree, pageBrick, 'Icon');
        const said = [...iconsApart(drawn, unionOf(tree, api, 'Icon'))];
        const placed = new Map<string, string>();
        for (const brick of brickPaths(tree)) {
            if (tree.bricks.get(brick)?.extension !== true) {
                continue;
            }
            const at = `${brick}/extension.yaml`;
            const space = textOf(parsed(tree.files.read(at))?.space);
            for (const page of pagesOf(tree, brick)) {
                const wrong = shown(page, drawn, at);
                if (wrong !== undefined) {
                    said.push(wrong);
                }
                if (orderOf(page) < 1) {
                    continue;
                }
                const place = `${space}/${String(orderOf(page))}`;
                const other = placed.get(place);
                if (other === undefined) {
                    placed.set(place, `${textOf(page.id)} of ${at}`);
                } else {
                    said.push(
                        `${at}: the page ${textOf(page.id)} is placed at ${String(orderOf(page))}, as the page ${other}: two pages of the space ${space} never tie`,
                    );
                }
            }
        }
        return said;
    },
    id: 'P-06',
    name: 'a page says an icon of the list and a place of its own',
    protects:
        'a face draws every extension apart and names none: the icons are one closed list, drawn by `packages/core/kernel/page` and read by the API word for word, and every page an extension gives or will give says one of them and its place in the tree, a number from 1 no other page of its space says',
};
