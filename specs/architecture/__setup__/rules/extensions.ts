import { factsOf } from '../graph.ts';
import type { Edge } from '../graph.ts';
import {
    api,
    brickOf,
    conformance,
    coreFile,
    extensions,
    fakeSystems,
    isScript,
    proof,
    proves,
    walk,
    within,
    zoneOf,
    zoneScripts,
} from '../place.ts';
import type { Rule } from '../rule.ts';
import type { Tree } from '../tree.ts';

function allowed(tree: Tree, file: string, brick: string, edge: Edge): boolean {
    if (edge.target.kind === 'builtin' || proves(tree, file, edge.specifier)) {
        return true;
    }
    if (edge.target.kind !== 'local') {
        return false;
    }
    const inside = edge.target.path;
    const proved = proof(tree, file);
    return (
        within(inside, api) ||
        within(inside, brick) ||
        (proved && (within(inside, conformance) || within(inside, fakeSystems)))
    );
}

// invariant: what an extension's product code may import is closed: the API, the runtime's modules and itself; its
// proofs add the suite of extensions, the fake systems of the root, and the libraries a test is written with.
export const extensionImports: Rule = {
    check(tree) {
        return extensions(tree).flatMap((brick) =>
            walk(tree, brick, isScript).flatMap((file) =>
                factsOf(tree, file)
                    .edges.filter((edge) => !allowed(tree, file, brick, edge))
                    .map((edge) =>
                        edge.target.kind === 'local' &&
                        tree.bricks.get(brickOf(tree, edge.target.path))?.extension === true
                            ? `${file}: imports ${edge.target.path}: an extension never imports another`
                            : `${file}: imports ${edge.specifier}: an extension imports the API (${api}), the standard library and itself`,
                    ),
            ),
        );
    },
    id: 'I-09',
    name: 'an extension imports the API, the standard library and itself',
    protects:
        'an extension can be read, proved and deleted alone: it knows no brick of the core and no other extension; its proofs may also import the kit of extensions and the fake systems the root shares',
};

// value: the folder of the command line's presenters, which read the documents of a contract and ask nothing.
function presenters(tree: Tree): string {
    const program = [...tree.zones.values()].find((zone) => zone.program);
    return program === undefined ? '' : `${program.path}/cli/presentation/presenter/`;
}

// invariant: from outside the spaces, a brick of a space is named by one file, and by the proofs.
export const handed: Rule = {
    check(tree) {
        const read = presenters(tree);
        return zoneScripts(tree)
            .filter(
                (file) =>
                    (tree.zones.get(zoneOf(tree, file))?.space ?? '') === '' && !proof(tree, file),
            )
            .flatMap((file) => {
                const program = tree.zones.get(zoneOf(tree, file))?.program === true;
                return factsOf(tree, file).edges.flatMap((edge) => {
                    const inside = edge.target.kind === 'local' ? edge.target.path : '';
                    if (inside === coreFile && !program) {
                        return [
                            `${file}: imports ${inside}: the composed core is a program's to import, and no unit below it`,
                        ];
                    }
                    const space = tree.zones.get(zoneOf(tree, inside))?.space ?? '';
                    const presented =
                        read !== '' && file.startsWith(read) && inside.includes('/contract/');
                    return inside !== '' && space !== '' && !presented
                        ? [
                              `${file}: imports ${inside}, a brick of the space ${space}: only \`${coreFile}\` names the bricks of the spaces`,
                          ]
                        : [];
                });
            });
    },
    id: 'I-15',
    name: 'only one file names the bricks of the spaces',
    protects:
        'a space is reached from outside the spaces by `core/core.ts` alone, which hands its bricks to the engine: a program composes the core and never reaches into a space',
};
