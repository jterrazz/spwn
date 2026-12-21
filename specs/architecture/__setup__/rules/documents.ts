import type { Node, Property, Refusals } from '../../../../core/kernel/schema/schema.ts';
import { bites, exercises } from '../../../../core/kernel/schema/schema.ts';
import { checkedRun } from '../../../../core/machine/overview/specs/overview/__setup__/checked.ts';
import { packDocument } from '../../../../core/machine/plugin/internal/domain/pack.ts';
import { defaultedRun } from '../../../../core/machine/plugin/specs/plugin/__setup__/defaulted.ts';
import { pluginRun } from '../../../../core/machine/plugin/specs/plugin/__setup__/pinned.ts';
import { document as manifest } from '../../../../core/plugin/manifest.ts';
import { run as effectRun } from '../../../../core/plugin/specs/effecttest/proof/__setup__/effecttest.ts';
import { effects } from '../../../../store/store.ts';
import type { Rule } from '../rule.ts';
import type { Run, Tree } from '../tree.ts';

// value: the proof no document gives alone, that a property changes a system: a run on the fake systems proves it.
const onASystem = 'effect';

type Read = readonly [Node | null, Refusals];

type Judged = {
    readonly judge: (file: string, raw: string) => Read;
    readonly named: () => string;
    readonly properties: () => readonly Property[];
};

// value: one document described once: its description, the folder that owns it, the name its files carry, and the
// run of one of its documents on the fake systems, which answers nothing when what the document asks is seen there.
type Described = {
    readonly document: Judged;
    readonly effects: null | Run;
    readonly folder: string;
    readonly name: string;
};

const ownRun = effectRun(effects);

// value: every document a person writes that is described on the schema of the kernel: a plugin, and a plugin pack
// (plan amendment 187); the next one is the Machinefile. A record of the engine's memory is not one: S-13 leaves it to
// the memory's own proofs.
export const documents: readonly Described[] = [
    {
        document: manifest,
        effects: checkedRun(defaultedRun(pluginRun((text) => ownRun(text)?.message ?? ''))),
        folder: 'core/plugin',
        name: 'manifest',
    },
    {
        document: packDocument,
        effects: null,
        folder: 'core/machine/plugin/internal/domain',
        name: 'pack',
    },
];

// value: the folders that describe a document the gate holds.
export const heldFolders: readonly string[] = documents.map((d) => d.folder);

const casesOf = (d: Described): string => `${d.folder}/specs/schema/${d.name}.cases.yaml`;
const pendingOf = (d: Described): string => `${d.folder}/specs/schema/pending.txt`;

// value: one case: a document as a person would write it, the exact refusals it is read with, none for a document
// that is read whole, and the proofs it claims, each as `<property> <proof>`.
type Case = {
    readonly file: string;
    readonly does: string;
    readonly given: string;
    readonly proves: readonly string[];
    readonly says: readonly string[];
};

// value: the account of one document: what it owes, what each case proves, what waits, and everything wrong in it,
// by the check that refuses it.
type Ledger = {
    readonly owed: readonly string[];
    readonly proved: Map<string, string>;
    readonly pending: string[];
    readonly shrunk: string[];
    readonly unowed: string[];
    readonly unproved: string[];
    readonly untrue: string[];
};

const quoted = (text: string): string => JSON.stringify(text);
const quotedAll = (list: readonly string[]): string => `[${list.map(quoted).join(' ')}]`;

const claim = (path: string, obligation: string): string =>
    `${path === '' ? '.' : path} ${obligation}`;

function owedOf(d: Described): readonly string[] {
    return d.document
        .properties()
        .flatMap((property) => property.owes.map((obligation) => claim(property.path, obligation)));
}

const caseKeys = new Set(['does', 'given', 'proves', 'says']);

function texts(value: unknown): readonly string[] | undefined {
    return Array.isArray(value) && value.every((one) => typeof one === 'string')
        ? value
        : undefined;
}

function caseOf(file: string, value: unknown, at: number): Case {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new Error(`case ${String(at)} is not a mapping`);
    }
    const unknown = Object.keys(value).filter((key) => !caseKeys.has(key));
    if (unknown.length > 0) {
        throw new Error(`case ${String(at)}: field ${unknown.join(', ')} not found in type Case`);
    }
    const field = (key: string): unknown => Reflect.get(value, key);
    const does = field('does');
    const given = field('given');
    return {
        does: typeof does === 'string' ? does : '',
        file,
        given: typeof given === 'string' ? given : '',
        proves: texts(field('proves')) ?? [],
        says: texts(field('says')) ?? [],
    };
}

function casesIn(tree: Tree, d: Described, ledger: Ledger): readonly Case[] {
    const paths = [casesOf(d)];
    if (d.document === manifest) {
        paths.push('core/plugin/specs/schema/contributions.cases.yaml');
    }
    return paths.flatMap((file) => {
        try {
            return casesFrom(tree, file);
        } catch (error) {
            const said = error instanceof Error ? error.message : String(error);
            ledger.untrue.push(`${file}: ${said.split(/\s+/u).join(' ')}`);
            return [];
        }
    });
}

function casesFrom(tree: Tree, file: string): readonly Case[] {
    const raw = tree.files.read(file);
    if (raw === undefined) {
        return [];
    }
    const read: unknown = Bun.YAML.parse(raw);
    if (read === null || read === undefined) {
        return [];
    }
    if (!Array.isArray(read)) {
        throw new TypeError('the cases are not a list');
    }
    return read.map((value: unknown, at) => caseOf(file, value, at + 1));
}

function runOf(tree: Tree, d: Described): null | Run {
    return tree.effects === undefined ? d.effects : tree.effects;
}

// value: one claim of a case to judge: the property it names, the proof it claims of it, and the document as read.
type Claimed = {
    readonly obligation: string;
    readonly property: Property;
    readonly read: Read;
};

function faultsOf(tree: Tree, d: Described, one: Case, claimed: Claimed): readonly string[] {
    const { obligation, property, read } = claimed;
    const run = runOf(tree, d);
    if (obligation === onASystem && run === null) {
        return [
            `\`${onASystem}\` is proved by a run on the fake systems, and no run is handed the documents of \`${d.document.named()}\` yet`,
        ];
    }
    if (obligation === onASystem && run !== null) {
        return bites(property, one.given, run);
    }
    const [root, refusals] = read;
    const fault = exercises(property, obligation, root, refusals);
    return fault === '' ? [] : [fault];
}

function judgeCase(tree: Tree, d: Described, one: Case, ledger: Ledger): void {
    const properties = new Map(
        d.document.properties().map((property) => [property.path, property]),
    );
    const read = d.document.judge('entry.yaml', one.given);
    const said = read[1].sentences();
    if (said.length !== one.says.length || said.some((sentence, at) => sentence !== one.says[at])) {
        ledger.untrue.push(
            `${one.file}: the case ${quoted(one.does)} says ${quotedAll(one.says)}, and its document is read with ${quotedAll(said)}`,
        );
    }
    if (one.proves.length === 0) {
        ledger.untrue.push(`${one.file}: the case ${quoted(one.does)} proves nothing`);
    }
    for (const claimed of one.proves) {
        const space = claimed.indexOf(' ');
        const path = space === -1 ? claimed : claimed.slice(0, space);
        const obligation = space === -1 ? '' : claimed.slice(space + 1);
        const property = properties.get(path.replace(/^\./u, ''));
        if (!ledger.owed.includes(claimed) || property === undefined) {
            ledger.unowed.push(
                `${one.file}: the case ${quoted(one.does)} proves \`${claimed}\`, which the document does not owe`,
            );
            continue;
        }
        const faults = faultsOf(tree, d, one, { obligation, property, read });
        for (const fault of faults) {
            ledger.untrue.push(
                `${one.file}: the case ${quoted(one.does)} does not prove \`${claimed}\`: ${fault}`,
            );
        }
        if (faults.length === 0) {
            ledger.proved.set(claimed, one.does);
        }
    }
}

function pendingLine(d: Described, line: string, ledger: Ledger): void {
    const mine = `${d.document.named()} `;
    const waiting = line.startsWith(mine) ? line.slice(mine.length) : undefined;
    const by = waiting === undefined ? undefined : ledger.proved.get(waiting);
    if (waiting === undefined || !ledger.owed.includes(waiting)) {
        ledger.unowed.push(`${pendingOf(d)}: \`${line}\` is owed by no property of a document`);
    } else if (ledger.pending.includes(waiting)) {
        ledger.shrunk.push(`${pendingOf(d)}: \`${line}\` is written twice`);
    } else if (by === undefined) {
        ledger.pending.push(waiting);
    } else {
        ledger.shrunk.push(
            `${pendingOf(d)}: \`${line}\` is pending, and the case ${quoted(by)} proves it: remove the line`,
        );
    }
}

export function ledgerOf(tree: Tree, d: Described): Ledger {
    const ledger: Ledger = {
        owed: owedOf(d),
        pending: [],
        proved: new Map(),
        shrunk: [],
        unowed: [],
        unproved: [],
        untrue: [],
    };
    for (const one of casesIn(tree, d, ledger)) {
        judgeCase(tree, d, one, ledger);
    }
    const raw = tree.files.read(pendingOf(d)) ?? '';
    for (const line of raw
        .trim()
        .split('\n')
        .filter((each) => each !== '')) {
        pendingLine(d, line, ledger);
    }
    for (const owed of ledger.owed) {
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

// invariant: every property a document supports owes its proofs, and each proof is a case or a pending line: a
// property with neither blocks.
export const supported: Rule = {
    check: (tree) => accounted(tree, (ledger) => ledger.unproved),
    id: 'S-09',
    name: 'every property of a document is proved or pending',
    protects:
        'what is supported is exactly the properties a description lists, and each owes its proofs: a proof with no case and no pending line blocks',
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
