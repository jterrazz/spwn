import { createHash } from 'node:crypto';
import { posix } from 'node:path';

import { caseFiles, cases, fixture, matches, programOf, read, text, treeOf } from './case.ts';
import type { Tree } from './case.ts';
import { isPackageData } from './data.ts';
import type { Folder } from './data.ts';
import { declaring } from './hosts.ts';
import type { Declaring } from './hosts.ts';
import type { Ledger } from './machine.ts';
import { RefusedError } from './refused.ts';
import type { Held } from './refused.ts';
import { all } from './systems.ts';
import type { System } from './systems.ts';
import { verify } from './verify.ts';

// value: one row a real run wrote, in the file of the system it ran on: the case, the hash of its bytes, the hash of
// the files it started from, and for a reader the image, the release, the program's version, the host, the runner's
// commit and the moment.

export interface Row {
    readonly at: string;
    readonly case: string;
    readonly fixture: string;
    readonly hash: string;
    readonly host: string;
    readonly image: string;
    readonly release: string;
    readonly runner: string;
    readonly system: string;
    readonly version: string;
}

// value: what the real runs attested of the system, read from its files as they are: the rows, the scenarios each system's
// attested cases ran, the cases still pending and the lines of `pending.txt`, and the answers no real run attested
// and the lines of `unattested.txt`.

export interface Attestation extends Held {
    readonly pending: readonly string[];
    readonly rows: readonly Row[];
    readonly unattested: readonly string[];
    readonly waiting: readonly string[];
}

function field(row: unknown, key: string): string {
    return typeof row === 'object' && row !== null && key in row
        ? text(Object.getOwnPropertyDescriptor(row, key)?.value)
        : '';
}

function rowsOf(tree: Tree, file: string): Row[] {
    const system = posix.basename(file, '.yaml');
    const said: unknown = Bun.YAML.parse(tree.read(file) ?? '');
    if (!Array.isArray(said)) {
        throw new RefusedError(`${file}: unreadable: a file of rows is a list`);
    }
    return said.map((row: unknown) => ({
        at: field(row, 'at'),
        case: field(row, 'case'),
        fixture: field(row, 'fixture'),
        hash: field(row, 'hash'),
        host: field(row, 'host'),
        image: field(row, 'image'),
        release: field(row, 'release'),
        runner: field(row, 'runner'),
        system,
        version: field(row, 'version'),
    }));
}

function lines(tree: Tree, file: string): string[] {
    return (tree.read(file) ?? '')
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '');
}

export function hash(bytes: string): string {
    return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

// value: the sum of the files a case starts from, by their paths and their bytes, none for a case that starts from an
// empty home.
export function fixtureSum(tree: Tree, path: string, named: string): string {
    const files = Object.entries(fixture(tree, posix.dirname(path), named));
    return named === '' ? '' : hash(JSON.stringify(files));
}

// value: whether the release a row says is one of the system whose file holds it.
function releasedAs(row: Row): boolean {
    return row.release.toLowerCase().replace(' ', '-').startsWith(row.system);
}

// invariant: a case is attested on a system when a row of that system's file names its path, the hash of its bytes and
// of the files it starts from, and a release of that system: a row attests its own system alone, and a case or a file
// edited since the run is attested no more. A scenario is attested
// on a system when every case that runs it there is attested; one a case runs there that is not is a line of
// `unattested.txt`, a scenario shape per system, and a scenario no case runs on a system is neither, and refused there.

export function attestation(
    tree: Tree,
    systems: readonly System[] = all(),
    pattern = cases,
): Attestation {
    const rows = tree.files
        .filter((file) => matches(file, 'attested/*.yaml'))
        .flatMap((file) => rowsOf(tree, file));
    const found = read(tree, pattern);
    const { byCase } = verify(tree, systems, pattern);
    const attestedOn = (system: string, file: string): boolean =>
        rows.some(
            (row) =>
                row.system === system &&
                row.case === file &&
                row.hash === hash(tree.read(file) ?? '') &&
                row.fixture === fixtureSum(tree, file, found[file]?.fixture ?? '') &&
                releasedAs(row),
        );
    const held = new Set<string>();
    const doubted = new Set<string>();
    const pending: string[] = [];
    for (const file of caseFiles(tree, pattern)) {
        const runnable = systems.filter((system) =>
            system.runs(programOf(file), found[file]?.kernel ?? ''),
        );
        if (runnable.some((system) => !attestedOn(system.name, file))) {
            pending.push(file);
        }
        for (const system of runnable) {
            const into = attestedOn(system.name, file) ? held : doubted;
            for (const scenario of byCase[file]?.[system.name] ?? []) {
                into.add(`${system.name}: ${scenario}`);
            }
        }
    }
    const scenarios = Object.fromEntries(
        systems.map((system) => [
            system.name,
            [...held]
                .filter((line) => !doubted.has(line) && line.startsWith(`${system.name}: `))
                .map((line) => line.slice(system.name.length + 2)),
        ]),
    );
    return {
        scenarios,
        listed: lines(tree, 'unattested.txt'),
        pending: pending.toSorted(),
        rows,
        unattested: [...doubted].toSorted(),
        waiting: lines(tree, 'pending.txt'),
    };
}

// value: what a machine holds the package's own programs to, read from the package's data its caller handed in: the
// attestation and its list, and the stand-ins its `declared.txt` lists. One value is read once, however many machines
// it makes.

export interface Holding {
    readonly declared: Declaring;
    readonly ledger: Ledger;
}

const holdings = new WeakMap<Folder, Holding>();

function listing(items: readonly string[]): string {
    return `[${items.join(', ')}]`;
}

function same(a: readonly string[], b: readonly string[]): boolean {
    return listing(a.toSorted()) === listing(b.toSorted());
}

// invariant: a folder of ledgers is what its cases say when its `unattested.txt` is the answers its cases leave
// unattested and its `pending.txt` the cases no real run attested; a line, or a row, no case stands behind is a
// disagreement, whoever wrote the folder.

export function disagreements(held: Attestation): string[] {
    return [
        ...(same(held.listed, held.unattested)
            ? []
            : [
                  `its unattested.txt says ${listing(held.listed)}, and its cases leave ${listing(held.unattested)} unattested`,
              ]),
        ...(same(held.waiting, held.pending)
            ? []
            : [
                  `its pending.txt says ${listing(held.waiting)}, and the cases pending are ${listing(held.pending)}`,
              ]),
    ];
}

export function holdingOf(data: Folder): Holding {
    const found = holdings.get(data);
    if (found !== undefined) {
        return found;
    }
    if (!isPackageData(data)) {
        throw new RefusedError(
            `the data of ${data.path} was not read by the package: a machine takes the package's data a loader read from a path, and a copy, a spread, a literal or an extension's folder is refused`,
        );
    }
    const attested = attestation(treeOf(data));
    const wrong = disagreements(attested);
    if (wrong.length > 0) {
        throw new RefusedError(
            `the ledgers of ${data.path} are not what its cases say: ${wrong.join('; ')}`,
        );
    }
    const { scenarios, listed } = attested;
    const made: Holding = {
        declared: declaring(data),
        ledger: { held: { scenarios, listed }, list: `${data.path}/unattested.txt` },
    };
    holdings.set(data, made);
    return made;
}
