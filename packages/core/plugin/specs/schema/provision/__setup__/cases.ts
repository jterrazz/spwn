import type { Node, Property, Refusals } from '../../../../../kernel/schema/schema.ts';
import { bites, exercises } from '../../../../../kernel/schema/schema.ts';

type Run = (document: string) => string;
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
export type Described = {
    readonly document: Judged;
    readonly effects: null | Run;
    readonly folder: string;
    readonly name: string;
};

// value: one case: a document as a person would write it, the exact refusals it is read with, none for a document
// that is read whole, and the proofs it claims, each as `<property> <proof>`.
export type Case = {
    readonly run?: (text: string) => string;
    readonly file: string;
    readonly does: string;
    readonly given: string;
    readonly proves: readonly string[];
    readonly says: readonly string[];
};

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

export function casesFrom(file: string, raw: string | undefined): readonly Case[] {
    const read: unknown = Bun.YAML.parse(raw ?? '[]');
    if (read === null || read === undefined) {
        return [];
    }
    if (!Array.isArray(read)) {
        throw new TypeError('the cases are not a list');
    }
    return read.map((value: unknown, at) => caseOf(file, value, at + 1));
}

export const declaredFile = 'packages/core/plugin/specs/schema/no-consumer.yaml';

export function declarations(raw: string | undefined): ReadonlyMap<string, string> {
    const listed = new Map<string, string>();
    const reasons: unknown = Bun.YAML.parse(raw ?? '{}');
    if (typeof reasons !== 'object' || reasons === null || Array.isArray(reasons)) {
        throw new TypeError('expected reasons by property');
    }
    for (const [key, reason] of Object.entries(reasons)) {
        listed.set(`${key} effect`, typeof reason === 'string' ? reason : '');
    }
    return listed;
}

export const pendingOf = (d: Described): string => `${d.folder}/specs/schema/pending.txt`;

// value: the account of one document: what it owes, what each case proves, what waits, and everything wrong in it,
// by the check that refuses it.
export type Ledger = {
    readonly owed: readonly string[];
    readonly proved: Map<string, string>;
    readonly pending: string[];
    readonly declared: ReadonlyMap<string, string>;
    readonly shrunk: string[];
    readonly unowed: string[];
    readonly unproved: string[];
    readonly untrue: string[];
};

const quoted = (text: string): string => JSON.stringify(text);
const quotedAll = (list: readonly string[]): string => `[${list.map(quoted).join(' ')}]`;

const claim = (path: string, obligation: string): string =>
    `${path === '' ? '.' : path} ${obligation}`;

export function owedOf(d: Described): readonly string[] {
    return d.document
        .properties()
        .flatMap((property) => property.owes.map((obligation) => claim(property.path, obligation)));
}

// value: one claim of a case to judge: the property it names, the proof it claims of it, and the document as read.
type Claimed = {
    readonly obligation: string;
    readonly property: Property;
    readonly read: Read;
};

function faultsOf(run: null | Run, d: Described, one: Case, claimed: Claimed): readonly string[] {
    const { obligation, property, read } = claimed;
    const seen = one.run ?? run;
    if (obligation === onASystem && seen === null) {
        return [
            `\`${onASystem}\` is proved by a run on the fake systems, and no run is handed the documents of \`${d.document.named()}\` yet`,
        ];
    }
    if (obligation === onASystem && seen !== null) {
        return bites(property, one.given, seen);
    }
    const [root, refusals] = read;
    const fault = exercises(property, obligation, root, refusals);
    return fault === '' ? [] : [fault];
}

export function judgeCase(run: null | Run, d: Described, one: Case, ledger: Ledger): void {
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
        const faults = faultsOf(run, d, one, { obligation, property, read });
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

export function pendingLine(d: Described, line: string, ledger: Ledger): void {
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

export function checkDeclared(ledger: Ledger): void {
    for (const [key, why] of ledger.declared) {
        if (!ledger.owed.includes(key) || !why.trim()) {
            ledger.unowed.push(`${declaredFile}: check the declaration and reason for ${key}`);
        }
        if (ledger.proved.has(key) || ledger.pending.includes(key)) {
            ledger.shrunk.push(`${declaredFile}: ${key} is also proved or pending`);
        }
    }
}
