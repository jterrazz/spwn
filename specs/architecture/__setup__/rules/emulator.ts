import { factsOf } from '../graph.ts';
import type { Edge } from '../graph.ts';
import {
    fakeSystems,
    isScript,
    marker,
    proof,
    walk,
    within,
    zoneOf,
    zoneScripts,
} from '../place.ts';
import type { Rule } from '../rule.ts';
import type { Tree } from '../tree.ts';

// value: the name the emulator is imported by, the specs member's subpath that holds it.
export const emulatorName = '@spwn/specs/systems';

// value: every TypeScript file outside the emulator: the zones', and the other proofs of the root.
function outside(tree: Tree): readonly string[] {
    return [
        ...zoneScripts(tree),
        ...walk(tree, marker, isScript).filter((file) => !within(file, fakeSystems)),
    ];
}

function named(edge: Edge): boolean {
    return edge.specifier === emulatorName || edge.specifier.startsWith(`${emulatorName}/`);
}

// value: an edge that lands in the emulator, by its name or by a path to one of its files.
function reaches(edge: Edge): boolean {
    return (
        (edge.target.kind === 'local' && within(edge.target.path, fakeSystems)) ||
        (edge.target.kind === 'unexported' && named(edge))
    );
}

// invariant: the emulator is a proof's: no product file imports it, whether a shipped entry reaches that file today or
// not, so no program can be composed with an emulated system (PLAN-TS amendment 19).
export const proved: Rule = {
    check(tree) {
        return outside(tree)
            .filter((file) => !proof(tree, file))
            .flatMap((file) =>
                factsOf(tree, file)
                    .edges.filter(reaches)
                    .map(
                        (edge) =>
                            `${file}: imports ${edge.specifier}: the emulator is a proof's, and a product file never imports it`,
                    ),
            );
    },
    id: 'I-19',
    name: "the emulator is a proof's",
    protects:
        'a shipped program is composed with the real system alone: the emulated one is imported by proofs, never by a file of the product',
};

// invariant: outside its folder the emulator is reached by the names its member exports alone, never by a path into
// its source, so what an extension builds on is its public API and nothing the package may change under it.
export const throughItsApi: Rule = {
    check(tree) {
        return outside(tree).flatMap((file) =>
            factsOf(tree, file)
                .edges.filter(
                    (edge) => reaches(edge) && (!named(edge) || edge.target.kind !== 'local'),
                )
                .map(
                    (edge) =>
                        `${file}: imports ${edge.specifier}: the emulator is reached through its public API, ${emulatorName}`,
                ),
        );
    },
    id: 'I-20',
    name: 'the emulator is reached through its public API',
    protects:
        "an extension's programs and slices are written against the package's primitives alone, so the package can change its machine without breaking one",
};

// invariant: the emulator imports nothing of a zone: no extension and nothing of the product. An extension extends it
// by handing it programs, never by being named in it.
export const standsAlone: Rule = {
    check(tree) {
        return walk(tree, fakeSystems, isScript).flatMap((file) =>
            factsOf(tree, file)
                .edges.filter(
                    (edge) => edge.target.kind === 'local' && zoneOf(tree, edge.target.path) !== '',
                )
                .map(
                    (edge) =>
                        `${file}: imports ${edge.specifier}: the emulator imports no extension and nothing of the product`,
                ),
        );
    },
    id: 'I-21',
    name: 'the emulator imports no extension',
    protects:
        'the package is the same for every extension: an extension declares its programs in its own folder and hands them to a machine, and the package never names one',
};
