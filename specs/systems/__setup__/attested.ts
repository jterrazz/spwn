import { createHash } from 'node:crypto';
import { posix } from 'node:path';

import { cases, dirTree, matches, programOf, read, verify } from './case.ts';
import type { Tree } from './case.ts';
import { name } from './program.ts';
import { all, models, Refused } from './systems.ts';

// value: one row a real run wrote, in the file of the system it ran on: the case it ran, the hash of the case's bytes
// it ran, and for a reader the image, the release, the program's version, the host, the runner's commit and the
// moment.
export interface Row {
    readonly at: string;
    readonly case: string;
    readonly hash: string;
    readonly host: string;
    readonly image: string;
    readonly release: string;
    readonly runner: string;
    readonly system: string;
    readonly version: string;
}

// value: what the real runs attested of the kit, read from its files as they are: the rows; the claims each system's
// attested cases ran, which are the answers a fake gives as attested; the cases some system that has their program
// attested not, and the lines of `pending.txt` that wait for them; and the answers no real run attested, system by
// system, and the lines of `unattested.txt` that list them.
export interface Attestation {
    readonly claims: Readonly<Record<string, readonly string[]>>;
    readonly listed: readonly string[];
    readonly pending: readonly string[];
    readonly rows: readonly Row[];
    readonly unattested: readonly string[];
    readonly waiting: readonly string[];
}

const rowFiles = 'attested/*.yaml';

function text(value: unknown): string {
    return value === undefined || value === null ? '' : String(value);
}

// value: the rows of one system's file, the system named by the file.
function rowsOf(tree: Tree, file: string): Row[] {
    const system = posix.basename(file, '.yaml');
    const said: unknown = Bun.YAML.parse(tree.read(file) ?? '');
    if (!Array.isArray(said)) {
        throw new Refused(`${file}: unreadable: a file of rows is a list`);
    }
    return said.map((row: unknown) => {
        const fields = (typeof row === 'object' && row !== null ? row : {}) as Record<
            string,
            unknown
        >;
        return {
            at: text(fields.at),
            case: text(fields.case),
            hash: text(fields.hash),
            host: text(fields.host),
            image: text(fields.image),
            release: text(fields.release),
            runner: text(fields.runner),
            system,
            version: text(fields.version),
        };
    });
}

function lines(tree: Tree, file: string): string[] {
    return (tree.read(file) ?? '')
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '');
}

function hash(bytes: string): string {
    return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

// invariant: a case is attested on a system when a row of that system's file names its path and the hash of its
// bytes: a row attests its own system alone, and a case edited since its run is attested no more. An answer is
// attested on a system when a case attested there ran its claim; every other answer of a program the system has is a
// line of `unattested.txt`, `<system>: <claim>`.
export function attestation(tree: Tree): Attestation {
    const rows = tree.files
        .filter((file) => matches(file, rowFiles))
        .flatMap((file) => rowsOf(tree, file));
    const found = read(tree);
    const verified = verify(tree);
    const attestedOn = (system: string, file: string): boolean =>
        rows.some(
            (row) =>
                row.system === system &&
                row.case === file &&
                row.hash === hash(tree.read(file) ?? ''),
        );
    const claims: Record<string, string[]> = {};
    const pending: string[] = [];
    for (const file of tree.files.filter((path) => matches(path, cases))) {
        const runnable = all().filter((system) =>
            system.runs(programOf(file), found[file]?.kernel ?? ''),
        );
        if (runnable.some((system) => !attestedOn(system.name, file))) {
            pending.push(file);
        }
        for (const system of runnable.filter((each) => attestedOn(each.name, file))) {
            claims[system.name] = [
                ...(claims[system.name] ?? []),
                ...(verified.byCase[file]?.[system.name] ?? []),
            ];
        }
    }
    const unattested = all().flatMap((system) =>
        models()
            .filter((model) => system.has([model.program]))
            .flatMap((model) => model.claims.map((claim) => name(claim, model.program)))
            .filter((claim) => claims[system.name]?.includes(claim) !== true)
            .map((claim) => `${system.name}: ${claim}`),
    );
    return {
        claims,
        listed: lines(tree, 'unattested.txt'),
        pending: pending.toSorted(),
        rows,
        unattested: [...new Set(unattested)].toSorted(),
        waiting: lines(tree, 'pending.txt'),
    };
}

let kit: Attestation | undefined;

// value: what the real runs attested of the kit's own folder, read once.
export function kitAttestation(): Attestation {
    kit ??= attestation(dirTree(posix.join(import.meta.dir, '..')));
    return kit;
}
