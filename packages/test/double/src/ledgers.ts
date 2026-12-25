import { attestation, disagreements } from './attested.ts';
import type { Attestation } from './attested.ts';
import { treeOf } from './case.ts';
import { requireExtensionFolder } from './data.ts';
import type { Extension, Program } from './define.ts';
import type { Ledger } from './machine.ts';
import { RefusedError } from './refused.ts';
import { all } from './systems.ts';
import type { System } from './systems.ts';
import { unexercised, verify } from './verify.ts';

// value: where an extension's cases are, under the folder of its programs: the folder a case is in names its program.

export const extensionCases = '*/cases/*.spec.yaml';

// value: the systems an extension's cases run on: the package's, each with the extension's programs it has, held to
// nothing, since what is attested is read from the cases.

export function verifying(programs: readonly Program[]): System[] {
    const unheld: Ledger = { held: { scenarios: {}, listed: [] }, list: '' };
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
// cases on every system that has it, each scenario is run by a case, and what no real run attested waits on a line of its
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

const held = new WeakMap<Extension, Ledger>();

// invariant: a machine holds an extension's programs to its ledgers only when they are what its cases say: no case
// disagrees and every scenario is run, its `unattested.txt` is the answers its cases leave unattested, and its
// `pending.txt` the cases no real run attested; a line no case stands behind answers nothing. One extension is read
// once, however many machines it extends.

export function heldBy(extension: Extension): Ledger {
    const found = held.get(extension);
    if (found !== undefined) {
        return found;
    }
    requireExtensionFolder(extension.folder);
    const { path } = extension.folder;
    const read = ledger(extension);
    const wrong = [...read.findings, ...disagreements(read)];
    if (wrong.length > 0) {
        throw new RefusedError(
            `the ledgers of ${path} are not what its cases say: ${wrong.join('; ')}`,
        );
    }
    const made: Ledger = {
        held: { scenarios: read.scenarios, listed: [...read.listed, ...read.shaped] },
        list: `${path}/unattested.txt`,
    };
    held.set(extension, made);
    return made;
}
