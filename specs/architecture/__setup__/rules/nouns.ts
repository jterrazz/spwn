import { brickPaths, kernel } from '../place.ts';
import type { Rule } from '../rule.ts';
import type { Brick, Tree } from '../tree.ts';

function bricksOf(tree: Tree): readonly Brick[] {
    return brickPaths(tree).flatMap((path) => {
        const brick = tree.bricks.get(path);
        return brick === undefined ? [] : [brick];
    });
}

function needs(tree: Tree, path: string, other: string): boolean {
    return tree.bricks.get(path)?.needs.includes(other) === true;
}

function owners(bricks: readonly Brick[]): {
    readonly named: ReadonlyMap<string, string>;
    readonly taken: readonly string[];
} {
    const named = new Map<string, string>();
    const taken: string[] = [];
    for (const brick of bricks) {
        const other = named.get(brick.name);
        if (other !== undefined) {
            taken.push(
                `${brick.path}: ${other} already has that name, and a call is named <brick>.<verb>`,
            );
        }
        named.set(brick.name, brick.path);
    }
    return { named, taken };
}

// value: what one call a brick gives says: under the name of a unit it does not need, the kernel's excepted, or else
// under a noun a brick it has no need with already gives.
type Giving = {
    readonly holder: string | undefined;
    readonly others: readonly string[];
    readonly path: string;
    readonly published: string;
};

function refused(tree: Tree, { holder, others, path, published }: Giving): readonly string[] {
    const [noun = ''] = published.split('.');
    if (
        holder !== undefined &&
        holder !== path &&
        tree.bricks.get(holder)?.zone !== kernel &&
        !needs(tree, path, holder)
    ) {
        return [
            `${path}/brick.yaml: gives ${published} under \`${noun}\`, the name of ${holder}, which it does not need`,
        ];
    }
    return others
        .filter((other) => other !== path && !needs(tree, path, other) && !needs(tree, other, path))
        .map(
            (other) =>
                `${path}/brick.yaml: gives ${published} under the noun \`${noun}\`, which ${other} gives too: two bricks share a noun only when one needs the other`,
        );
}

function given(
    tree: Tree,
    named: ReadonlyMap<string, string>,
    bricks: readonly Brick[],
): readonly string[] {
    const said: string[] = [];
    const givers = new Map<string, readonly string[]>();
    for (const brick of bricks) {
        for (const published of brick.publishes) {
            const [noun = ''] = published.split('.');
            const others = givers.get(noun) ?? [];
            said.push(
                ...refused(tree, { holder: named.get(noun), others, path: brick.path, published }),
            );
            if (!others.includes(brick.path)) {
                givers.set(noun, [...others, brick.path]);
            }
        }
    }
    return said;
}

// invariant: a call is answered by one unit, under the noun the command line says: no two units, bricks, extensions
// and the program alike, share a name, a brick gives a call under the name of another unit only when it needs it (the
// kernel's names are everyone's), and two bricks give calls under one noun only when one needs the other.
export const nouns: Rule = {
    check: (tree) => {
        const bricks = bricksOf(tree);
        const { named, taken } = owners(bricks);
        return [...taken, ...given(tree, named, bricks)];
    },
    id: 'V-02',
    name: 'one noun, one owner',
    protects:
        'a call is answered by exactly one unit, under the noun the command line says: no two units have one name, and two bricks give calls under one noun only when one needs the other',
};
