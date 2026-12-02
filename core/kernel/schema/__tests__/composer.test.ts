import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { Reading } from '../reading.ts';
import type { Node } from '../schema.ts';
import { tree } from '../tree.ts';
import { attacks, byteAttacks } from './__setup__/attacks.ts';
import { recipes } from './__setup__/recipes.ts';

const root = resolve(import.meta.dir, '../../../..');

// value: the oracle's module, the Go of the rework under `__legacy__/go` with the paths it had at the root.
const oracle = join(root, '__legacy__/go');

// value: the Go driver of the differential, in the port's folder of the oracle: it writes seeded documents and the
// oracle's reading of each.
const driver = join(oracle, 'specs/port/schema-fuzz/driver');

// value: the oracle's two documents kept under `internal/`, which only a test laid over the folder of each reaches.
const inside = ['core/machine/image', 'core/machine/machine'].map(
    (brick) => `${brick}/internal/infrastructure/own`,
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
    const reading = new Reading({ file: 'fuzz.yaml', head: 'kind', retired: [], see: '' });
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

// value: what the driver wrote for its flags, compared; its own error when it could not run.
function driven(flags: readonly string[], given = ''): readonly [number, string[]] {
    const folder = mkdtempSync(join(tmpdir(), 'schema-fuzz-'));
    const out = join(folder, 'judged.jsonl');
    const handed = join(folder, 'given.jsonl');
    writeFileSync(handed, given);
    const more = given === '' ? [] : ['-given', handed];
    const ran = Bun.spawnSync(
        ['env', 'GOWORK=off', 'go', 'run', '-mod=mod', '.', ...flags, ...more, '-out', out],
        { cwd: driver },
    );
    const written = ran.exitCode === 0 ? readFileSync(out, 'utf8') : '';
    rmSync(folder, { force: true, recursive: true });
    const lines = written.split('\n').filter((line) => line !== '').length;
    return [lines, ran.exitCode === 0 ? differences(written) : [ran.stderr.toString()]];
}

describe('composer', () => {
    test('the port reads 6,000 seeded documents exactly as the oracle reads them', () => {
        // Given - the Go driver's documents from seed 1: printed, written as the engine writes its state, and mutated
        const [count, found] = driven(['-seed', '1', '-n', '1500']);

        // Then - the port says the same, document by document, in the same words
        expect(found.slice(0, 10)).toStrictEqual([]);
        expect(count).toBe(6000);
    }, 300_000);

    test('the port resolves every word of the resolver and 4,000 seeded scalars as the oracle does', () => {
        // Given - the words go-yaml's resolver decides, then one scalar a seed in one of seven frames
        const [count, found] = driven(['-scalars', '-seed', '1', '-n', '4000']);

        // Then - each is nothing, a yes or no, a number or a text as the oracle says, at the same place
        expect(found.slice(0, 10)).toStrictEqual([]);
        expect(count).toBeGreaterThan(4200);
    }, 300_000);

    test('the port reads the documents that were read wrong, or refused, before it', () => {
        // Given - the documents a reader that is not go-yaml reads otherwise, judged by the oracle
        const texts = attacks.map((one) => JSON.stringify(one));
        const bytes = byteAttacks.map((one) =>
            JSON.stringify({ base64: Buffer.from(one).toString('base64') }),
        );
        const [count, found] = driven([], [...texts, ...bytes].join('\n'));

        // Then - the port answers each as the oracle does
        expect(found.slice(0, 10)).toStrictEqual([]);
        expect(count).toBe(attacks.length + byteAttacks.length);
    }, 300_000);

    test('the port reads the two state files the oracle keeps under internal as the oracle does', () => {
        // Given - the machine's record and the image store, judged by a test laid over the folder of each
        const folder = mkdtempSync(join(tmpdir(), 'schema-own-'));
        const dump = join(oracle, 'specs/port/schema-fuzz/testdata/dump_test.go');
        const laid = inside.map((one): [string, string] => [
            join(oracle, one, 'port_dump_test.go'),
            dump,
        ]);
        const overlay = join(folder, 'overlay.json');
        writeFileSync(overlay, JSON.stringify({ Replace: Object.fromEntries(laid) }));
        const owners = inside.map((one) => `./${one}`);
        const flags = ['-count=1', '-overlay', overlay];
        const handed = ['-args', `-port.out=${folder}`, '-port.seeds=300'];
        const ran = Bun.spawnSync(
            ['env', 'GOWORK=off', 'go', 'test', ...flags, ...owners, ...handed],
            {
                cwd: oracle,
            },
        );
        const files = readdirSync(folder).filter((one) => one.endsWith('.jsonl'));
        const written = files.map((one) => readFileSync(join(folder, one), 'utf8')).join('\n');
        rmSync(folder, { force: true, recursive: true });

        // Then - both are read alike, 1,200 documents each
        expect(ran.exitCode === 0 ? '' : ran.stdout.toString()).toBe('');
        expect(differences(written).slice(0, 10)).toStrictEqual([]);
        expect(files).toHaveLength(2);
        expect(written.split('\n').filter((line) => line !== '')).toHaveLength(2400);
    }, 300_000);
});
