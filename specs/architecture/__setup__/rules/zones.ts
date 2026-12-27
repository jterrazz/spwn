import { factsOf } from '../graph.ts';
import {
    brickPaths,
    conformance,
    engineZone,
    kernel,
    proof,
    zoneOf,
    zonePaths,
    zoneScripts,
} from '../place.ts';
import type { Rule } from '../rule.ts';
import type { Tree } from '../tree.ts';

// value: the files of a tree each with the files of the tree it imports.
export function localImports(tree: Tree, file: string): readonly string[] {
    return factsOf(tree, file).edges.flatMap((edge) =>
        edge.target.kind === 'local' ? [edge.target.path] : [],
    );
}

function declaredOrder(tree: Tree): readonly string[] {
    const said: string[] = [];
    for (const path of zonePaths(tree)) {
        for (const imported of tree.zones.get(path)?.imports ?? []) {
            if (!tree.zones.has(imported) || imported === path) {
                said.push(`${path}/zone.yaml: imports ${imported}, which is no other zone`);
            } else if (tree.zones.get(imported)?.imports.includes(path) === true) {
                said.push(`${path}/zone.yaml: imports ${imported}, which imports it back`);
            }
        }
    }
    return said;
}

function neededOrder(tree: Tree): readonly string[] {
    const said: string[] = [];
    for (const path of brickPaths(tree)) {
        const brick = tree.bricks.get(path);
        for (const need of brick?.needs ?? []) {
            const target = tree.bricks.get(need);
            if (target === undefined || need === path) {
                said.push(`${path}: needs ${need}, which is no other brick`);
            } else if (
                brick !== undefined &&
                target.zone !== brick.zone &&
                tree.zones.get(brick.zone)?.imports.includes(target.zone) !== true
            ) {
                said.push(
                    `${path}: needs ${need}, and ${brick.zone} does not import ${target.zone}: zones import downward only`,
                );
            }
        }
    }
    return said;
}

// value: whether an import is the specimen extension, named by a proof: the one extension anything but a program's list
// may name, so that no proof of the core names an extension a program ships.
function specimenInAProof(tree: Tree, file: string, inside: string): boolean {
    const zone = tree.zones.get(zoneOf(tree, inside));
    return (
        zone !== undefined &&
        zone.specimen !== '' &&
        proof(tree, file) &&
        `${inside}/`.startsWith(`${zone.path}/${zone.specimen}/`)
    );
}

function importedOrder(tree: Tree): readonly string[] {
    const said: string[] = [];
    for (const file of zoneScripts(tree)) {
        const from = zoneOf(tree, file);
        for (const inside of localImports(tree, file)) {
            const to = zoneOf(tree, inside);
            const suite = proof(tree, file) && `${inside}/`.startsWith(`${conformance}/`);
            const allowed = tree.zones.get(from)?.imports.includes(to) === true;
            if (
                to !== '' &&
                to !== from &&
                !allowed &&
                !suite &&
                !specimenInAProof(tree, file, inside)
            ) {
                said.push(
                    `${file}: imports ${inside}, and ${from} does not import ${to}: zones import downward only`,
                );
            }
        }
    }
    return said;
}

export const zoneOrder: Rule = {
    check: (tree) => [...declaredOrder(tree), ...neededOrder(tree), ...importedOrder(tree)],
    id: 'I-01',
    name: 'zones import downward only',
    protects:
        'packages/core/kernel <- packages/core/extension <- packages/core/engine <- packages/core/machine <- packages/core/agent <- packages/core/os <- app; a primitive sees the kernel alone, an extension the API of extensions alone, the store the plugin API alone, and ui sees nothing',
};

export const standalone: Rule = {
    check(tree) {
        return brickPaths(tree).flatMap((path) => {
            const brick = tree.bricks.get(path);
            return (brick?.needs ?? [])
                .filter(
                    (need) =>
                        brick !== undefined &&
                        tree.bricks.get(need)?.zone === brick.zone &&
                        tree.zones.get(brick.zone)?.standalone === true,
                )
                .map(
                    (need) =>
                        `${path}: needs ${need}, and a brick of ${brick?.zone ?? ''} needs no brick of it`,
                );
        });
    },
    id: 'I-02',
    name: 'a primitive needs no brick',
    protects:
        'a primitive stands alone: it can be used, and judged, with nothing else of the product',
};

function cycle(tree: Tree, start: string, trail: readonly string[]): readonly string[] | undefined {
    for (const need of tree.bricks.get(trail.at(-1) ?? '')?.needs ?? []) {
        if (need === start) {
            return [...trail, need];
        }
        if (tree.bricks.has(need) && !trail.includes(need)) {
            const loop = cycle(tree, start, [...trail, need]);
            if (loop !== undefined) {
                return loop;
            }
        }
    }
    return undefined;
}

export const acyclic: Rule = {
    check(tree) {
        return brickPaths(tree).flatMap((path) => {
            const loop = cycle(tree, path, [path]);
            return loop === undefined ? [] : [`a cycle of needs: ${loop.join(' -> ')}`];
        });
    },
    id: 'I-03',
    name: 'no cycle of needs',
    protects: 'every brick can be built, proved and read before the bricks that need it',
};

// invariant: the engine stands under the spaces: its zone imports the kernel and the APIs, and nothing else.
export const under: Rule = {
    check(tree) {
        const zone = tree.zones.get(engineZone);
        if (zone === undefined) {
            return [
                `product.yaml: ${engineZone} is no zone: the core is the kernel, the two APIs, the engine and the three spaces`,
            ];
        }
        return zone.imports.flatMap((imported) => {
            const below = tree.zones.get(imported);
            if (below !== undefined && below.space !== '') {
                return [
                    `${engineZone}/zone.yaml: imports ${imported}, the space ${below.space}: the engine names no brick of a space`,
                ];
            }
            return imported !== kernel && below?.api !== true
                ? [
                      `${engineZone}/zone.yaml: imports ${imported}: the engine stands on the kernel and the APIs alone`,
                  ]
                : [];
        });
    },
    id: 'I-14',
    name: 'the engine names no brick of a space',
    protects:
        'the engine runs under the three spaces and composes whole with none: its zone imports the kernel and the APIs alone, so a space can be read, changed or deleted without the engine knowing',
};
