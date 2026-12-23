import ts from 'typescript';

import { factsOf } from '../graph.ts';
import type { Edge } from '../graph.ts';
import {
    isScript,
    marker,
    proof,
    walk,
    walkEmulator,
    within,
    withinEmulator,
    zoneScripts,
} from '../place.ts';
import type { Rule } from '../rule.ts';
import { lineOf, nodesOf, sourceOf } from '../syntax.ts';
import { artefact } from '../tree.ts';
import type { Tree } from '../tree.ts';

// value: the folder of tier R's harness and the name it is imported by, which its files alone sit behind;
// and the folder of the rules, which name what they refuse.
export const sandboxFolders = [
    'packages/test/cell',
    'packages/test/specs/cell',
    'packages/test/specs/contract',
] as const;
const sandboxSource = 'packages/test/cell';
export const harnessName = '@spwn/test/cell';
export function withinSandbox(path: string): boolean {
    return sandboxFolders.some((folder) => within(path, folder));
}

// value: beyond its folders, the harness imports the service port and the builder alone.
export function portOrBuilder(path: string): boolean {
    return path === 'packages/test/service.ts' || within(path, 'packages/test/specification');
}

export const laws = 'specs/architecture';

// value: every TypeScript file outside the harness: the zones', the emulator's and the proofs of the root.
export function outside(tree: Tree): readonly string[] {
    return [...zoneScripts(tree), ...walkEmulator(tree, isScript), ...walk(tree, marker, isScript)];
}

function reachesHarness(edge: Edge): boolean {
    return (
        (edge.target.kind === 'local' && withinSandbox(edge.target.path)) ||
        (edge.target.kind === 'unexported' &&
            (edge.specifier === harnessName || edge.specifier.startsWith(`${harnessName}/`)))
    );
}

// invariant: tier R's harness is a test's: no file of the product and no file of the emulator imports it, so no
// program is composed with a box and no emulated machine leans on one (TIER-R c10).
export const harnessApart: Rule = {
    check(tree) {
        return outside(tree)
            .filter((file) => withinEmulator(file) || !proof(tree, file))
            .flatMap((file) =>
                factsOf(tree, file)
                    .edges.filter((edge) => reachesHarness(edge))
                    .map(
                        (edge) =>
                            `${file}: imports ${edge.specifier}: tier R's harness is a test's, and no product or emulator file imports it`,
                    ),
            );
    },
    id: 'R-01',
    name: "tier R's harness is a test's",
    protects:
        'what ships and what the emulator proves never depend on a box: a box is how a test of real programs runs, nothing more',
};

// invariant: the harness imports no member of the workspace, by its name or by a path out of its folder: it holds
// tests of the product and is held by none of it (TIER-R c10).
export const harnessAlone: Rule = {
    check(tree) {
        return sandboxFolders
            .flatMap((folder) => walk(tree, folder, isScript))
            .flatMap((file) =>
                factsOf(tree, file)
                    .edges.filter(
                        (edge) =>
                            edge.target.kind === 'unexported' ||
                            (edge.target.kind === 'local' &&
                                !withinSandbox(edge.target.path) &&
                                !portOrBuilder(edge.target.path)),
                    )
                    .map(
                        (edge) =>
                            `${file}: imports ${edge.specifier}: tier R's harness imports no member of the workspace`,
                    ),
            );
    },
    id: 'R-02',
    name: "tier R's harness imports no member",
    protects:
        'a box is the same for every brick it runs: no change of the product can change how its tests are boxed',
};

// value: where a box hands its subject what its opener wrote, which the harness alone reads.
const boxFolder = '/run/spwn-box';

export function isText(
    node: ts.Node,
): node is ts.NoSubstitutionTemplateLiteral | ts.StringLiteral | ts.TemplateLiteralLikeNode {
    return (
        ts.isStringLiteral(node) ||
        ts.isNoSubstitutionTemplateLiteral(node) ||
        ts.isTemplateHead(node) ||
        ts.isTemplateMiddle(node) ||
        ts.isTemplateTail(node)
    );
}

// invariant: only the harness reads the folder of the box it is in: a test asks the harness, so what a box hands
// its subject can change with the harness alone (TIER-R c10).
export const boxRead: Rule = {
    check(tree) {
        return outside(tree)
            .filter((file) => !within(file, laws))
            .flatMap((file) =>
                nodesOf(sourceOf(tree, file))
                    .filter((node) => isText(node) && node.text.includes(boxFolder))
                    .map(
                        (node) =>
                            `${file}: line ${String(lineOf(node))} names ${boxFolder}: only tier R's harness reads the box it is in`,
                    ),
            );
    },
    id: 'R-03',
    name: "only the harness reads a box's folder",
    protects:
        'a test reads its box through the harness alone, so a box can change without a test reading it wrong',
};

// value: the words that mark a CI runner as a throwaway one, the one file that writes them, the two that read them,
// a cell's and a bin's, and the tests of each reader, which hand it the words to prove it takes them.
const ciMark = 'marked for TIER-R by amendment 61';
const writer = '.github/workflows/real.yaml';
const readers = [
    `${sandboxSource}/src/linux/marker.regex`,
    `${sandboxSource}/src/__tests__`,
    'packages/test/double/src/bin.ts',
    'packages/test/specs/emulator/bin/bin.test.ts',
] as const;
const kept = /(?:\.[cm]?tsx?|\.sh|\.ya?ml|\.regex|^Makefile|\/Makefile)$/u;
const unread: ReadonlySet<string> = new Set(['docs']);

// invariant: the words that mark a CI runner as a throwaway guest, which let a box open on it, are written by the
// workflow of tier R alone and read by the marker's two predicates: no other script, configuration or test says them, so
// no other host can be marked by the tree (TIER-R c9). The workflow's folder is a dot folder, which no walk enters.
export const markedOnce: Rule = {
    check(tree) {
        return tree.files
            .list('')
            .filter((entry) => !artefact(entry.name) && !unread.has(entry.name))
            .flatMap((entry) =>
                entry.folder
                    ? walk(tree, entry.name, (path) => kept.test(path))
                    : kept.test(entry.name)
                      ? [entry.name]
                      : [],
            )
            .filter(
                (file) =>
                    !within(file, laws) &&
                    !readers.some((reader) => within(file, reader)) &&
                    file !== writer,
            )
            .filter((file) => (tree.files.read(file) ?? '').includes(ciMark))
            .map(
                (file) =>
                    `${file}: says ${ciMark}: only ${writer} marks a runner as a throwaway guest`,
            );
    },
    id: 'R-07',
    name: 'only the workflow of tier R marks a runner',
    protects:
        'a box opens on a throwaway guest alone: no file but the CI workflow can mark a host as one',
};
