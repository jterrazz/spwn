import { packDocument } from '../../../../packages/core/machine/plugin/internal/domain/pack.ts';
import { document as manifest } from '../../../../packages/core/plugin/manifest.ts';
import { provisioned } from '../../../../packages/core/plugin/specs/schema/provision/__setup__/batch.ts';
import {
    casesFrom,
    checkDeclared,
    declarations,
    declaredFile,
    judgeCase,
    owedOf,
    pendingLine,
    pendingOf,
} from '../../../../packages/core/plugin/specs/schema/provision/__setup__/cases.ts';
import type {
    Case,
    Described,
    Ledger,
} from '../../../../packages/core/plugin/specs/schema/provision/__setup__/cases.ts';
import type { Rule } from '../rule.ts';
import type { Tree } from '../tree.ts';
import { machineFile } from './provisioning.ts';

const provision = 'packages/core/plugin/specs/schema/provision.cases.yaml';

// invariant: an effect of a plugin is proved in the provisioning cases alone, where the bricks of the engine read the
// file themselves. No run is handed a document here, so a proof that reads a field for the product has nowhere to stand.
// value: every document a person writes that is described on the schema of the kernel: a plugin, and a plugin pack; the
// next one is the Machinefile. A record of the engine's memory is not one: S-13 leaves it to the memory's own proofs.
export const documents: readonly Described[] = [
    {
        document: manifest,
        effects: null,
        folder: 'packages/core/plugin',
        name: 'manifest',
    },
    {
        document: packDocument,
        effects: null,
        folder: 'packages/core/machine/plugin/internal/domain',
        name: 'pack',
    },
];

// value: the folders that describe a document the gate holds.
export const heldFolders: readonly string[] = documents.map((d) => d.folder);

const casesOf = (d: Described): string => `${d.folder}/specs/schema/${d.name}.cases.yaml`;

function casesIn(tree: Tree, d: Described, ledger: Ledger): readonly Case[] {
    const paths = [casesOf(d)];
    if (d.document === manifest) {
        paths.push('packages/core/plugin/specs/schema/contributions.cases.yaml', provision);
    }
    return paths.flatMap((file) => {
        try {
            const cases = casesFrom(file, tree.files.read(file));
            if (tree.effects !== undefined || cases.length === 0) {
                return cases;
            }
            if (file !== provision) {
                return cases;
            }
            const answer = provisioned(cases, machineFile);
            return cases.map((one) => ({ ...one, run: (text: string) => answer(one, text) }));
        } catch (error) {
            const said = error instanceof Error ? error.message : String(error);
            ledger.untrue.push(`${file}: ${said.split(/\s+/u).join(' ')}`);
            return [];
        }
    });
}

export function ledgerOf(tree: Tree, d: Described): Ledger {
    const ledger: Ledger = {
        declared: d.document === manifest ? declarations(tree.files.read(declaredFile)) : new Map(),
        owed: owedOf(d),
        pending: [],
        proved: new Map(),
        shrunk: [],
        unowed: [],
        unproved: [],
        untrue: [],
    };
    for (const one of casesIn(tree, d, ledger)) {
        judgeCase(tree.effects === undefined ? d.effects : tree.effects, d, one, ledger);
    }
    const raw = tree.files.read(pendingOf(d)) ?? '';
    for (const line of raw
        .trim()
        .split('\n')
        .filter((each) => each !== '')) {
        pendingLine(d, line, ledger);
    }
    checkDeclared(ledger);
    for (const owed of ledger.owed) {
        if (ledger.declared.has(owed)) {
            continue;
        }
        if (!ledger.proved.has(owed) && !ledger.pending.includes(owed)) {
            ledger.unproved.push(
                `${pendingOf(d)}: \`${d.document.named()} ${owed}\` is owed: no case proves it, and no line says it is pending`,
            );
        }
    }
    return ledger;
}

function accounted(tree: Tree, pick: (ledger: Ledger) => readonly string[]): readonly string[] {
    return documents.flatMap((d) => pick(ledgerOf(tree, d)));
}

// invariant: each obligation has a case, a pending line or a checked declaration without a consumer.
export const supported: Rule = {
    check: (tree) => accounted(tree, (ledger) => ledger.unproved),
    id: 'S-09',
    name: 'every property of a document is proved, pending or declared without a consumer',
    protects:
        'what is supported is exactly the properties a description lists, and each owes its proofs: each check needs a case, a pending line or a reason why no consumer exists',
};

// invariant: a case and a pending line name a proof the document owes: a key that leaves the schema takes its cases
// and its lines with it.
export const owedAlone: Rule = {
    check: (tree) => accounted(tree, (ledger) => ledger.unowed),
    id: 'S-10',
    name: 'a proof names what its document owes',
    protects:
        'a key that leaves a description takes its cases and its pending lines with it, in the same change',
};

// invariant: the pending list only shrinks: a line a case already proves is removed, and none is written twice.
export const shrinking: Rule = {
    check: (tree) => accounted(tree, (ledger) => ledger.shrunk),
    id: 'S-11',
    name: 'the pending list only shrinks',
    protects:
        'a proof that waits is a line someone removes: a line a case already proves, or a line written twice, fails',
};

// invariant: a case is true: its document is read with exactly the refusals it says, and it exercises each proof it
// claims; an effect proof is true when it bites.
export const truthful: Rule = {
    check: (tree) => accounted(tree, (ledger) => ledger.untrue),
    id: 'S-12',
    name: 'a case proves what it claims',
    protects:
        'a case is a small document, the exact refusals it is read with, and the proofs it claims: a sentence that changed, or a claim its document does not exercise, fails; and an `effect` it claims is proved by the one run on fake systems, which bites: red without the property, red again with its word swapped',
};
