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

function given(tree: Tree, named: ReadonlyMap<string, string>, bricks: readonly Brick[]): string[] {
    const said: string[] = [];
    const givers = new Map<string, string[]>();
    for (const brick of bricks.filter((each) => !each.extension)) {
        for (const published of brick.publishes) {
            const [noun = ''] = published.split('.');
            const holder = named.get(noun);
            const others = givers.get(noun) ?? [];
            if (
                holder !== undefined &&
                holder !== brick.path &&
                tree.bricks.get(holder)?.zone !== kernel &&
                !needs(tree, brick.path, holder)
            ) {
                said.push(
                    `${brick.path}/brick.yaml: gives ${published} under \`${noun}\`, the name of ${holder}, which it does not need`,
                );
            } else {
                for (const other of others) {
                    if (
                        other !== brick.path &&
                        !needs(tree, brick.path, other) &&
                        !needs(tree, other, brick.path)
                    ) {
                        said.push(
                            `${brick.path}/brick.yaml: gives ${published} under the noun \`${noun}\`, which ${other} gives too: two bricks share a noun only when one needs the other`,
                        );
                    }
                }
            }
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
