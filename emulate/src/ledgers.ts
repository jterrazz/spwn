import { attestation } from './attested.ts';
import type { Attestation } from './attested.ts';
import { treeOf } from './case.ts';
import type { Extension, Program } from './define.ts';
import type { Ledger } from './machine.ts';
import { RefusedError } from './refused.ts';
import { all } from './systems.ts';
import type { System } from './systems.ts';
import { unexercised, verify } from './verify.ts';

// value: where an extension's cases are, under the folder of its programs: the folder a case is in names its program.

const extensionCases = '*/cases/*.spec.yaml';

// value: the systems an extension's cases run on: the package's, each with the extension's programs it has, held to
// nothing, since what is attested is read from the cases.

export function verifying(programs: readonly Program[]): System[] {
    const unheld: Ledger = { held: { claims: {}, listed: [] }, list: '' };
    const ledgers = new Map(programs.map((each) => [each.program, unheld]));
    return all().map((system) =>
        system.extended(
            programs,
            programs
                .filter((each) => each.path[system.name] !== undefined)
                .map((each) => each.program),
            ledgers,
        ),
    );
}

// value: what an extension's own ledgers say, read from the folder it was handed: the rows its real runs wrote, the
// cases still pending and its `pending.txt`, the answers no real run attested and its `unattested.txt`, and what its
// cases found of its programs.

export interface Ledgers extends Attestation {
    readonly findings: readonly string[];
}

// invariant: an extension is held as the package is, in its own folder: each of its programs answers each of its
// cases on every system that has it, each claim is run by a case, and what no real run attested waits on a line of its
// own `unattested.txt`.

export function ledger(extension: Extension): Ledgers {
    const tree = treeOf(extension.folder);
    const systems = verifying(extension.programs);
    const verified = verify(tree, systems, extensionCases);
    return {
        ...attestation(tree, systems, extensionCases),
        findings: [
            ...verified.findings,
            ...unexercised(verified.ran, extension.programs),
        ].toSorted(),
    };
}

function said(lines: readonly string[]): string {
    return `[${lines.join(', ')}]`;
}

function same(a: readonly string[], b: readonly string[]): boolean {
    return said(a.toSorted()) === said(b.toSorted());
}

const held = new WeakMap<Extension, Ledger>();

// invariant: a machine holds an extension's programs to its ledgers only when they are what its cases say: no case
// disagrees and every claim is run, its `unattested.txt` is the answers its cases leave unattested, and its
// `pending.txt` the cases no real run attested; a line no case stands behind answers nothing. One extension is read
// once, however many machines it extends.

export function heldBy(extension: Extension): Ledger {
    const found = held.get(extension);
    if (found !== undefined) {
        return found;
    }
    const { path } = extension.folder;
    const read = ledger(extension);
    const wrong = [
        ...read.findings,
        ...(same(read.listed, read.unattested)
            ? []
            : [
                  `its unattested.txt says ${said(read.listed)}, and its cases leave ${said(read.unattested)} unattested`,
              ]),
        ...(same(read.waiting, read.pending)
            ? []
            : [
                  `its pending.txt says ${said(read.waiting)}, and the cases pending are ${said(read.pending)}`,
              ]),
    ];
    if (wrong.length > 0) {
        throw new RefusedError(
            `the ledgers of ${path} are not what its cases say: ${wrong.join('; ')}`,
        );
    }
    const made: Ledger = {
        held: { claims: read.claims, listed: read.listed },
        list: `${path}/unattested.txt`,
    };
    held.set(extension, made);
    return made;
}
