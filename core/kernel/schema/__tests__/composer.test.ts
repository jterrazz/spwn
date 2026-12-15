import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Reading } from '../reading.ts';
import type { Node } from '../schema.ts';
import { tree } from '../tree.ts';
import { attacks, byteAttacks } from './__setup__/attacks.ts';
import { recipes } from './__setup__/recipes.ts';

// value: what the Go oracle's driver and its laid tests wrote, frozen when the Go was deleted (tag `legacy-go`, at
// `__legacy__/go/specs/port/schema-fuzz`): each document it wrote, its bytes and the oracle's reading of it, gzipped.
const frozen = join(import.meta.dir, '__fixtures__/oracle');

type Tree = {
    readonly column: number;
    readonly form: number;
    readonly items: readonly Tree[];
    readonly keys: readonly Tree[];
    readonly line: number;
    readonly text: string;
};

type Said = {
    readonly column: number;
    readonly line: number;
    readonly nearest: string;
    readonly path: string;
    readonly rule: string;
    readonly says: string;
};

type Judged = {
    readonly case: string;
    readonly kind: string;
    readonly raw: string;
    readonly refusals: readonly Said[];
    readonly tree: null | Tree;
};

function grown(n: Node | null): null | Tree {
    if (n === null) {
        return null;
    }
    const keys = n.keys.map(grown).filter((one) => one !== null);
    const items = n.items.map(grown).filter((one) => one !== null);
    return { form: n.form, line: n.line, column: n.column, text: n.text, keys, items };
}

function shown(said: readonly Said[]): string {
    return JSON.stringify(
        said.map((one) => [one.line, one.column, one.path, one.rule, one.says, one.nearest]),
    );
}

// value: a yes or no the port refuses and the oracle read as no: a row of `specs/port/divergences.md`, "The schema".
function worded(one: Said): boolean {
    return one.rule === 'wrong-type' && one.says.includes(' is a yes or no written `');
}

// value: what the port answers for a document the oracle judged: the tree and the refusals, those of the reading
// itself alone for a document that is no recipe.
function read(judged: Judged): readonly [Node | null, readonly Said[]] {
    const raw = Uint8Array.from(atob(judged.raw), (character) => character.codePointAt(0) ?? 0);
    if (judged.kind === 'recipe') {
        const [node, refusals] = recipes.judge('fuzz.yaml', raw);
        return [node, refusals.list];
    }
    const reading = new Reading({ file: 'fuzz.yaml', head: 'kind', see: '' });
    return [tree(raw, reading), reading.sorted().list];
}

// invariant: the port reads every document as the oracle did: the same tree with every place, and the same refusals
// at the same places in the same words, go-yaml's own included. One difference is let through, a row of the
// divergences: a yes or no written otherwise than `true` or `false`, which the port refuses where the oracle read
// no, and then judged no rule across the keys.
function compared(judged: Judged): string {
    const [node, port] = read(judged);
    const mine = judged.kind === 'recipe' ? judged.refusals : judged.refusals.filter(structural);
    const strict = port.some(worded);
    const go = strict ? mine.filter((one) => !one.rule.startsWith('rule.')) : mine;
    const said = strict ? port.filter((one) => !worded(one)) : port;
    const trees = JSON.stringify(grown(node)) === JSON.stringify(judged.tree);
    return trees && shown(go) === shown(said)
        ? ''
        : `${judged.case} ${JSON.stringify(atob(judged.raw))}: Go ${shown(go)} ${JSON.stringify(judged.tree)}, TypeScript ${shown(said)} ${JSON.stringify(grown(node))}`;
}

function structural(one: Said): boolean {
    return one.rule === 'unreadable' || one.rule === 'strict';
}

function parsed(line: string): Judged {
    const found: unknown = JSON.parse(line);
    const empty: Judged = { case: '', kind: '', raw: '', refusals: [], tree: null };
    return typeof found === 'object' && found !== null && 'raw' in found && 'kind' in found
        ? Object.assign(empty, found)
        : empty;
}

function differences(written: string): string[] {
    return written
        .split('\n')
        .filter((line) => line !== '')
        .map(parsed)
        .map(compared)
        .filter((one) => one !== '');
}

// value: the documents the oracle judged into a frozen file, as it wrote them.
function unzipped(name: string): string {
    const zipped = readFileSync(join(frozen, `${name}.jsonl.gz`));
    return new TextDecoder().decode(Bun.gunzipSync(zipped));
}

// value: the documents of a frozen file, counted, and each the port reads otherwise than the oracle did.
function replayed(name: string): readonly [number, string[]] {
    const written = unzipped(name);
    return [written.split('\n').filter((line) => line !== '').length, differences(written)];
}

describe('composer', () => {
    test('the port reads 6,000 seeded documents exactly as the oracle reads them', () => {
        // Given - the Go driver's documents from seed 1: printed, written as the engine writes its state, and mutated
        const [count, found] = replayed('seeded');

        // Then - the port says the same, document by document, in the same words
        expect(found.slice(0, 10)).toStrictEqual([]);
        expect(count).toBe(6000);
    });

    test('the port resolves every word of the resolver and 4,000 seeded scalars as the oracle does', () => {
        // Given - the words go-yaml's resolver decides, then one scalar a seed in one of seven frames
        const [count, found] = replayed('scalars');

        // Then - each is nothing, a yes or no, a number or a text as the oracle says, at the same place
        expect(found.slice(0, 10)).toStrictEqual([]);
        expect(count).toBeGreaterThan(4200);
    });

    test('the port reads the documents that were read wrong, or refused, before it', () => {
        // Given - the documents a reader that is not go-yaml reads otherwise, judged by the oracle
        const asked = [...attacks, ...byteAttacks].map((one) =>
            Buffer.from(one).toString('base64'),
        );
        const [count, found] = replayed('attacks');
        const raws = unzipped('attacks')
            .split('\n')
            .filter((line) => line !== '')
            .map((line) => parsed(line).raw);

        // Then - the oracle judged every attack, and the port answers each as the oracle does
        expect(raws).toStrictEqual(asked);
        expect(found.slice(0, 10)).toStrictEqual([]);
        expect(count).toBe(attacks.length + byteAttacks.length);
    });

    test('the port reads the two state files the oracle keeps under internal as the oracle does', () => {
        // Given - the machine's record and the image store, as the oracle wrote and judged each
        const records = ['image-record', 'machine-record'].map(replayed);

        // Then - both are read alike, 1,200 documents each
        expect(records.flatMap(([, found]) => found).slice(0, 10)).toStrictEqual([]);
        expect(records.map(([count]) => count)).toStrictEqual([1200, 1200]);
    });
});
