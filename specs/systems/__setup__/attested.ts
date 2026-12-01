import { createHash } from 'node:crypto';
import { posix } from 'node:path';

import { cases, dirTree, matches, programOf, read, text } from './case.ts';
import type { Tree } from './case.ts';
import { name } from './program.ts';
import { RefusedError } from './refused.ts';
import type { Held } from './refused.ts';
import { all, kitFolder, models } from './systems.ts';
import { verify } from './verify.ts';

// value: one row a real run wrote, in the file of the system it ran on: the case, the hash of its bytes, and for a
// reader the image, the release, the program's version, the host, the runner's commit and the moment.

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

// value: what the real runs attested of the kit, read from its files as they are: the rows, the claims each system's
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

function hash(bytes: string): string {
    return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function unattestedOf(claims: Readonly<Record<string, readonly string[]>>): string[] {
    const found = all().flatMap((system) =>
        models()
            .filter((model) => system.has([model.program]))
            .flatMap((model) => model.claims.map((claim) => name(claim, model.program)))
            .filter((claim) => claims[system.name]?.includes(claim) !== true)
            .map((claim) => `${system.name}: ${claim}`),
    );
    return [...new Set(found)].toSorted();
}

// invariant: a case is attested on a system when a row of that system's file names its path and the hash of its
// bytes: a row attests its own system alone, and a case edited since its run is attested no more. An answer is
// attested on a system when a case attested there ran its claim.

export function attestation(tree: Tree): Attestation {
    const rows = tree.files
        .filter((file) => matches(file, 'attested/*.yaml'))
        .flatMap((file) => rowsOf(tree, file));
    const found = read(tree);
    const { byCase } = verify(tree);
    const attestedOn = (system: string, file: string): boolean =>
        rows.some(
            (row) =>
                row.system === system &&
                row.case === file &&
                row.hash === hash(tree.read(file) ?? ''),
        );
    const held = new Set<string>();
    const doubted = new Set<string>();
    const pending: string[] = [];
    for (const file of tree.files.filter((path) => matches(path, cases))) {
        const runnable = all().filter((system) =>
            system.runs(programOf(file), found[file]?.kernel ?? ''),
        );
        if (runnable.some((system) => !attestedOn(system.name, file))) {
            pending.push(file);
        }
        for (const system of runnable) {
            const into = attestedOn(system.name, file) ? held : doubted;
            for (const claim of byCase[file]?.[system.name] ?? []) {
                into.add(`${system.name}: ${claim}`);
            }
        }
    }
    const claims = Object.fromEntries(
        all().map((system) => [
            system.name,
            [...held]
                .filter((line) => !doubted.has(line) && line.startsWith(`${system.name}: `))
                .map((line) => line.slice(system.name.length + 2)),
        ]),
    );
    return {
        claims,
        listed: lines(tree, 'unattested.txt'),
        pending: pending.toSorted(),
        rows,
        unattested: unattestedOf(claims),
        waiting: lines(tree, 'pending.txt'),
    };
}

let kit: Attestation | undefined;

export function kitAttestation(): Attestation {
    kit ??= attestation(dirTree(kitFolder));
    return kit;
}
