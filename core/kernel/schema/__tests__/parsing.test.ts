import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Reading } from '../reading.ts';
import type { Node } from '../schema.ts';
import { tree } from '../tree.ts';
import { recipes } from './__setup__/recipes.ts';

// value: the Go driver of the fuzz, in the port's folder: it writes seeded documents and the oracle's reading of each.
const driver = join(
    import.meta.dir,
    '..',
    '..',
    '..',
    '..',
    'specs',
    'port',
    'schema-fuzz',
    'driver',
);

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

// value: the refusals the port makes where the oracle reads, each a row of `specs/port/divergences.md`, "The schema".
function deliberate(said: readonly Said[]): boolean {
    return said.some(
        (one) =>
            one.says.includes('a line break of YAML 1.1') ||
            one.says.includes('read otherwise by go-yaml'),
    );
}

function unreadable(said: readonly Said[]): boolean {
    return said.some((one) => one.rule === 'unreadable' && one.says.startsWith('it is not YAML'));
}

// invariant: the port reads every document the oracle read as the oracle did: a document one of them reads whole the
// other reads whole too, with the same tree and every place; one both read as YAML has the same refusals in the same
// words; and one the oracle refuses the port refuses, as no YAML or by a refusal, though it may say another refusal
// where one of the two found no YAML (`specs/port/divergences.md`, "The schema"). A document of another kind is held
// to its tree and to the refusals of the reading itself.
function compared(judged: Judged): string {
    const raw = Uint8Array.from(atob(judged.raw), (character) => character.codePointAt(0) ?? 0);
    const reading = new Reading({ file: 'fuzz.yaml', head: 'kind', retired: [], see: '' });
    const root = judged.kind === 'recipe' ? recipes.judge('fuzz.yaml', raw)[0] : tree(raw, reading);
    const refusals =
        judged.kind === 'recipe' ? recipes.judge('fuzz.yaml', raw)[1].list : reading.sorted().list;
    const go =
        judged.kind === 'recipe'
            ? judged.refusals
            : judged.refusals.filter((one) => one.rule === 'unreadable' || one.rule === 'strict');
    const port: readonly Said[] = refusals;
    if (unreadable(go) || unreadable(port)) {
        return (go.length > 0 && port.length > 0) || deliberate(port)
            ? ''
            : `${judged.case}: Go ${shown(go)}, TypeScript ${shown(port)}`;
    }
    const trees = JSON.stringify(grown(root)) === JSON.stringify(judged.tree);
    return trees && shown(go) === shown(port)
        ? ''
        : `${judged.case} ${JSON.stringify(atob(judged.raw))}: Go ${shown(go)} ${JSON.stringify(judged.tree)}, TypeScript ${shown(port)} ${JSON.stringify(grown(root))}`;
}

function parsed(line: string): Judged {
    const read: unknown = JSON.parse(line);
    const empty: Judged = { case: '', kind: '', raw: '', refusals: [], tree: null };
    return typeof read === 'object' && read !== null && 'raw' in read && 'kind' in read
        ? Object.assign(empty, read)
        : empty;
}

describe('parsing', () => {
    test('the port reads 6,000 seeded documents exactly as the oracle reads them', () => {
        // Given - the Go driver's documents from seed 1: printed, written as the engine writes its state, and mutated
        const folder = mkdtempSync(join(tmpdir(), 'schema-fuzz-'));
        const out = join(folder, 'judged.jsonl');
        const driven = Bun.spawnSync(
            ['go', 'run', '-mod=mod', '.', '-seed', '1', '-n', '1500', '-out', out],
            { cwd: driver },
        );
        const differences =
            driven.exitCode === 0
                ? readFileSync(out, 'utf8')
                      .split('\n')
                      .filter((line) => line !== '')
                      .map(parsed)
                      .map(compared)
                      .filter((one) => one !== '')
                : [driven.stderr.toString()];
        rmSync(folder, { force: true, recursive: true });

        // Then - the port says the same, document by document
        expect(differences.slice(0, 10)).toStrictEqual([]);
        expect(differences).toHaveLength(0);
    }, 300_000);
});
