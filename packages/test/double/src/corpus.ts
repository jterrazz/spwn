import { attestation, hash } from './attested.ts';
import type { Attestation, Row } from './attested.ts';
import { programOf, read, treeOf } from './case.ts';
import type { Case, Tree } from './case.ts';
import type { Folder } from './data.ts';
import type { Program } from './define.ts';
import type { Slice } from './slice.ts';
import type { System } from './systems.ts';

// value: the cases of one folder of data read together with what its real runs attested, the programs it holds its
// cases to, the slices they declare and the systems they run on: what a page of the reference is written from.

export interface Corpus {
    readonly attested: Attestation;
    readonly found: Readonly<Record<string, Case>>;
    readonly programs: readonly Program[];
    readonly slices: readonly Slice<unknown>[];
    readonly systems: readonly System[];
    readonly tree: Tree;
}

export interface Held {
    readonly folder: Folder;
    readonly pattern: string;
    readonly programs: readonly Program[];
    readonly slices: readonly Slice<unknown>[];
    readonly systems: readonly System[];
}

export function corpusOf(held: Held): Corpus {
    const tree = treeOf(held.folder);
    return {
        attested: attestation(tree, held.systems, held.pattern),
        found: read(tree, held.pattern),
        programs: held.programs,
        slices: held.slices,
        systems: held.systems,
        tree,
    };
}

export function row(corpus: Corpus, system: string, path: string): Row | undefined {
    const bytes = corpus.tree.read(path) ?? '';
    return corpus.attested.rows.find(
        (each) => each.system === system && each.case === path && each.hash === hash(bytes),
    );
}

export function programNames(corpus: Corpus): string[] {
    return [
        ...new Set([
            ...corpus.programs.map((each) => each.program),
            ...Object.keys(corpus.found).map(programOf),
        ]),
    ].toSorted();
}

export function casesOf(corpus: Corpus, program: string): string[] {
    return Object.keys(corpus.found)
        .filter((path) => programOf(path) === program)
        .toSorted();
}

export function runnable(corpus: Corpus, path: string): System[] {
    return corpus.systems.filter((system) =>
        system.runs(programOf(path), corpus.found[path]?.kernel ?? ''),
    );
}

export function sliceNames(corpus: Corpus): string[] {
    return [...new Set(corpus.slices.map((each) => each.name))].toSorted();
}

export function sliceNamed(corpus: Corpus, name: string): Slice<unknown>[] {
    return corpus.slices.filter((each) => each.name === name).slice(0, 1);
}

export function givenBy(corpus: Corpus, name: string): string[] {
    return Object.entries(corpus.found)
        .filter(([, one]) => one.serve.some((entry) => name in (entry.given ?? {})))
        .map(([path]) => path)
        .toSorted();
}
