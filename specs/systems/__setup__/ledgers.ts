import { join } from 'node:path';

import { attestation } from './attested.ts';
import type { Attestation } from './attested.ts';
import { dirTree } from './case.ts';
import type { Program } from './define.ts';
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
    const ledgers = new Map(
        programs
            .filter((each) => each.declared === undefined)
            .map((each) => [each.program, unheld]),
    );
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

// value: what an extension's own ledgers say, read from the one folder its programs name: the rows its real runs
// wrote, the cases still pending and its `pending.txt`, the answers no real run attested and its `unattested.txt`, and
// what its cases found of its programs.

export interface Ledgers extends Attestation {
    readonly findings: readonly string[];
}

export function folderOf(programs: readonly Program[]): string {
    const folders = new Set(programs.map((each) => each.ledgers));
    const [folder] = folders;
    if (folders.size !== 1 || folder === undefined) {
        throw new RefusedError(
            `${programs.map((each) => each.program).join(', ')}: the programs of one set of ledgers name one folder`,
        );
    }
    return folder;
}

// invariant: an extension is held as the package is, in its own folder: each of its programs answers each of its
// cases on every system that has it, each claim is run by a case, and what no real run attested waits on a line of its
// own `unattested.txt`.

export function ledger(programs: readonly Program[]): Ledgers {
    const tree = dirTree(folderOf(programs));
    const systems = verifying(programs);
    const verified = verify(tree, systems, extensionCases);
    return {
        ...attestation(tree, systems, extensionCases),
        findings: [...verified.findings, ...unexercised(verified.ran, programs)].toSorted(),
    };
}

// value: the ledger a machine holds a set of an extension's programs to, its list named by its path for a refusal.

export function heldBy(programs: readonly Program[]): Ledger {
    return { held: ledger(programs), list: join(folderOf(programs), 'unattested.txt') };
}
