import { factsOf } from '../graph.ts';
import { proof, underSpecs } from '../place.ts';
import type { Rule } from '../rule.ts';
import { productFiles } from '../syntax.ts';
import type { Tree } from '../tree.ts';

// value: whether a module a file reaches is a proof's: a file under a `specs` folder, a test file or a file of a
// folder of tests.
function written(tree: Tree, path: string): boolean {
    return underSpecs(path) || proof(tree, path);
}

// invariant: product code imports no proof: a file under a `specs` folder, a test or a file of a folder of tests is
// imported by a proof alone, by any edge, a type's included; the shipped build's metafile check (`Makefile`, `specs/
// shipped`) holds the same border on what a build really takes.
function unproved(tree: Tree): readonly string[] {
    return productFiles(tree).flatMap((file) =>
        factsOf(tree, file).edges.flatMap((edge) =>
            edge.target.kind === 'local' && written(tree, edge.target.path)
                ? [
                      `${file}: imports ${edge.target.path}: product code never imports test code; what is under a \`specs\` folder or is a test is imported by a proof alone`,
                  ]
                : [],
        ),
    );
}

export const unprovedF01: Rule = {
    check: unproved,
    id: 'F-01',
    name: 'product code never imports test code',
    protects:
        'what ships links nothing written for a proof: a file under a `specs` folder, a test or a file of a folder of tests is imported by a proof, and by nothing else',
};
