import { factsOf } from '../graph.ts';
import {
    applicationLayer,
    brickOf,
    domainLayer,
    layered,
    layeredFiles,
    layerOf,
    proves,
} from '../place.ts';
import type { Rule } from '../rule.ts';
import type { Tree } from '../tree.ts';

const io =
    'a contract and a domain do no I/O; what needs the world is a gateway of the application, filled by an adapter';

// value: each layered file of the tree, with its layer.
function layeredOf(tree: Tree): readonly { readonly file: string; readonly layer: number }[] {
    return layered(tree).flatMap((brick) =>
        layeredFiles(tree, brick).map(({ file, folder }) => ({ file, layer: layerOf(folder) })),
    );
}

// invariant: which layer imports which is the toolchain's to hold, on the resolved graph of each member
// (`typescript.architecture.layers` of the zones' `studio.config.ts`); what it cannot see is a file in no layer.
export const layers: Rule = {
    check: (tree) =>
        layeredOf(tree).flatMap(({ file, layer }) =>
            layer < 0 ? [`${file}: in no layer of the brick`] : [],
        ),
    id: 'I-05',
    name: 'layers import leftward only',
    protects:
        'contract <- domain <- application <- infrastructure <- composition: a rule never depends on a technology',
};

// value: what reaches the world from a contract or a domain: a module of the runtime, or a global of it by value.
function impure(global: string): boolean {
    return global === 'Math.random' || !global.startsWith('Math.');
}

export const purity: Rule = {
    check(tree) {
        return layeredOf(tree)
            .filter(({ layer }) => layer >= 0 && layer <= domainLayer)
            .flatMap(({ file }) => {
                const facts = factsOf(tree, file);
                const imported = facts.edges
                    .filter(
                        (edge) =>
                            edge.target.kind === 'builtin' && !proves(tree, file, edge.specifier),
                    )
                    .map((edge) => `${file}: imports ${edge.specifier}: ${io}`);
                const said = [...new Set(facts.globals.filter((global) => impure(global)))].map(
                    (global) => `${file}: says ${global}: ${io}`,
                );
                return [...imported, ...said];
            });
    },
    id: 'I-06',
    name: 'a contract and a domain do no I/O',
    protects:
        'what is true with nothing running stays true: no file, no network, no clock, no process',
};

export const vocabulary: Rule = {
    check(tree) {
        return layeredOf(tree)
            .filter(({ layer }) => layer >= 0 && layer <= applicationLayer)
            .flatMap(({ file }) =>
                factsOf(tree, file).edges.flatMap((edge) => {
                    const owner =
                        edge.target.kind === 'local' ? brickOf(tree, edge.target.path) : '';
                    return tree.bricks.get(owner)?.ring === 'machinery'
                        ? [
                              `${file}: imports ${owner}, machinery of core: a contract, a domain and an application speak its vocabulary alone`,
                          ]
                        : [];
                }),
            );
    },
    id: 'I-07',
    name: 'a contract, a domain and an application speak the vocabulary of the kernel',
    protects: 'the machinery that derives programs is for adapters, proofs and programs alone',
};
