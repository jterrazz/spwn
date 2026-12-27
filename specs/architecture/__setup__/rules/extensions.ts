import { factsOf } from '../graph.ts';
import type { Edge } from '../graph.ts';
import {
    api,
    brickOf,
    conformance,
    coreFile,
    extensions,
    isScript,
    proof,
    proves,
    walk,
    within,
    withinEmulator,
    zoneOf,
    zoneScripts,
} from '../place.ts';
import type { Rule } from '../rule.ts';
import type { Tree } from '../tree.ts';

// value: the two files an extension's product code reaches the API by: what it is written with, and what its pages are
// drawn with.
export const faces: readonly string[] = [`${api}/index.ts`, `${api}/display.ts`];

const hostGrant = 'host-files';

// value: the runtime's modules the grant host-files reaches: files, paths and the host's own description; no other
// module of the runtime (a process, a thread, a script, a network) is reached by it.
export const hostModules: readonly string[] = [
    'node:fs',
    'node:fs/promises',
    'node:path',
    'node:os',
];

const reachesHost = `an extension reaches the host in internal/infrastructure/ alone, under the grant ${hostGrant}`;

// value: what is wrong with one import of an extension's file, or nothing: the API by its two faces, and itself; the
// runtime's modules only in its adapters, and only when its `extension.yaml` grants `host-files`; its proofs add the
// runtime, the suite of extensions, the emulator, and the libraries a test is written with.
function hostRefused(
    tree: Tree,
    file: string,
    brick: string,
    specifier: string,
): string | undefined {
    if (!within(file, `${brick}/internal/infrastructure`)) {
        return `${file}: imports ${specifier}: ${reachesHost}`;
    }
    if (tree.bricks.get(brick)?.grants.includes(hostGrant) !== true) {
        return `${file}: imports ${specifier}, and ${brick}/extension.yaml grants no ${hostGrant}: ${reachesHost}`;
    }
    return hostModules.includes(specifier)
        ? undefined
        : `${file}: imports ${specifier}: ${hostGrant} reaches ${hostModules.join(', ')} alone`;
}

function reached(inside: string, brick: string, proved: boolean): boolean {
    return (
        faces.includes(inside) ||
        within(inside, brick) ||
        (proved && (within(inside, api) || within(inside, conformance) || withinEmulator(inside)))
    );
}

function refused(tree: Tree, file: string, brick: string, edge: Edge): string | undefined {
    const proved = proof(tree, file);
    if (proves(tree, file, edge.specifier) || (proved && edge.target.kind === 'builtin')) {
        return undefined;
    }
    if (edge.target.kind === 'builtin') {
        return hostRefused(tree, file, brick, edge.specifier);
    }
    const inside = edge.target.kind === 'local' ? edge.target.path : '';
    if (!proved && within(inside, brick) && proof(tree, inside)) {
        return `${file}: imports ${inside}: an extension's code never imports a proof of its own, which reaches what its code may not`;
    }
    if (reached(inside, brick, proved)) {
        return undefined;
    }
    return tree.bricks.get(brickOf(tree, inside))?.extension === true
        ? `${file}: imports ${inside}: an extension never imports another`
        : `${file}: imports ${edge.specifier}: an extension imports the two faces of the API (${faces.join(', ')}) and itself`;
}

// invariant: what an extension's product code may import is closed: the two faces of the API and itself, and the
// runtime's modules in its adapters under the grant `host-files`; its proofs add the runtime, the suite of extensions,
// the emulator, and the libraries a test is written with.
export const extensionImports: Rule = {
    check(tree) {
        return extensions(tree).flatMap((brick) =>
            walk(tree, brick, isScript).flatMap((file) =>
                factsOf(tree, file).edges.flatMap((edge) => {
                    const said = refused(tree, file, brick, edge);
                    return said === undefined ? [] : [said];
                }),
            ),
        );
    },
    id: 'I-09',
    name: 'an extension imports the two faces of the API and itself',
    protects:
        'an extension can be read, proved and deleted alone: it knows no file of the core beyond the two faces of the API and no other extension, and reaches the host only where its owner granted it; its proofs may also import the kit of extensions and the emulator',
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
        'a space is reached from outside the spaces by `packages/core/core.ts` alone, which hands its bricks to the engine: a program composes the core and never reaches into a space',
};
