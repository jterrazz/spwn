import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { unsure } from '../domain/record.ts';
import type { Exact } from './exact.ts';
import { byHand, copyOf, evident } from './identity.ts';
import type { Act, Notice } from './planning.ts';

// invariant: success can mean already installed. An unrecognized or missing summary grants no receipt.
export function installedBy(exact: Exact, ran: Ran, update: boolean): boolean {
    const { name, version, way } = exact;
    if (evident(way)) {
        return true;
    }
    const lines = [ran.output, ran.errors ?? ''].join('\n').split(/\r?\n/u);
    if (way === 'apt') {
        const unpack = `Unpacking ${name} (${version})`;
        const plain = lines.map((line) => line.replace(/(?<=^Unpacking [^ :]+):\S+/u, ''));
        return plain.some(
            (line) => line === `${unpack} ...` || (update && line.startsWith(`${unpack} over (`)),
        );
    }
    if (way === 'cask') {
        const summary = `${name} was successfully ${update ? 'upgraded' : 'installed'}!`;
        return lines.some((line) => line === summary || line.endsWith(` ${summary}`));
    }
    return lines.some((line) => {
        const keg = line.split(`/Cellar/${name}/`)[1] ?? '';
        return /^[^/:]+: [0-9,]+ files?\b/u.test(keg);
    });
}

// value: which packages a step brought: its own, and one of a later step its words name. A manager of evidence brings
// the one tool its step names, and no word of it says another.
export function broughtBy(act: Act, ran: Ran, update: boolean): (one: Act) => boolean {
    return (one) =>
        one.exact !== undefined &&
        (one === act || !evident(one.exact.way)) &&
        installedBy(one.exact, ran, update);
}

const unknown = 'no receipt, so Spwn does not know who installed it';

function manual(way: string, name: string, why = unknown): string {
    const by = byHand(way, [name]);
    return by === undefined ? why : `${why}. To remove it yourself, run \`${by.repair}\``;
}

// value: the names the machine held before this plugin. An old record says it by leaving them out of what it added.
export function heldBy(record: Install): readonly string[] {
    const old = record.receipts === undefined && record.begun !== true;
    return record.before ?? (old ? record.names.filter((one) => !record.added.includes(one)) : []);
}

// value: whether an unfinished move of the plugin asked that manager for a name, so nothing says it was there before.
function movedTo(at: Install | undefined, way: string, name: string): boolean {
    return at?.elsewhere?.some((one) => one.way === way && one.names.includes(name)) === true;
}

// value: the same for a new record, keeping what an earlier record by the same manager says of a name.
export function heldBefore(
    { names, way }: Pick<Install, 'names' | 'way'>,
    at: Install | undefined,
    inventory: undefined | { readonly installed: (name: string) => boolean },
): readonly string[] {
    return names.filter((name) =>
        at?.way === way && at.names.includes(name)
            ? heldBy(at).includes(name)
            : inventory?.installed(name) === true && !movedTo(at, way, name),
    );
}

export function legacy(record: Install | undefined): readonly string[] {
    if (!record) {
        return [];
    }
    return unsure(record).map(
        (name) => `${record.plugin}: leave ${name} on removal, ${manual(record.way, name)}`,
    );
}

const first =
    'it was there when this plugin was installed, and Spwn does not know who installed it';

// value: why a copy cannot be said to be the one Spwn installed, as a sentence of one copy, then of several.
const whys = {
    changed: ['the installed copy changed', 'the installed copies changed'],
    first: [
        first,
        'they were there before their plugins, and Spwn does not know who installed them',
    ],
    seen: [
        'it is on the machine, and Spwn does not know who installed it',
        'they are on the machine, and Spwn does not know who installed them',
    ],
    unknown: [unknown, 'no receipt, so Spwn does not know who installed them'],
    unreadable: [
        'the installed copy is missing or its receipt is unreadable',
        'the installed copies are missing or their receipts are unreadable',
    ],
} as const;

export type Why = 'unsure' | keyof typeof whys;

export async function whyLeft(
    context: Context,
    machine: Machine,
    record: Install,
    name: string,
): Promise<undefined | Why> {
    const receipt = record.receipts?.find((one) => one.name === name);
    if (!receipt) {
        if (unsure(record).includes(name)) {
            return 'unsure';
        }
        return heldBy(record).includes(name) ? 'first' : 'unknown';
    }
    const now = await copyOf(context, machine, record.way, name);
    if (now === undefined) {
        return 'unreadable';
    }
    return now === receipt.copy ? undefined : 'changed';
}

// invariant: a copy a person confirmed for updates is never removed: no receipt of an install says it is Spwn's.
export async function leftBecause(
    context: Context,
    machine: Machine,
    record: Install,
    name: string,
): Promise<string | undefined> {
    const why = await whyLeft(context, machine, record, name);
    if (why === 'unknown' || why === 'unsure') {
        return manual(record.way, name);
    }
    if (why !== undefined) {
        return whys[why][0];
    }
    return record.receipts?.find((one) => one.name === name)?.confirmed === true
        ? manual(record.way, name, 'it was confirmed for updates only')
        : undefined;
}

// value: a copy an update leaves, by the plugin that names it and its manager, and why.
export type LeftCopy = {
    readonly name: string;
    readonly plugin: string;
    readonly way: string;
    readonly why: Why;
};

// value: the sentence of the copies Spwn installed before it kept receipts, which wait for a person.
function waits(old: readonly LeftCopy[]): string {
    const names = [...new Set(old.map((one) => `${one.name} (${one.way})`))].join(', ');
    return `Spwn installed ${names} before it kept receipts, so an update leaves what it cannot tell from another copy. Apply the file by day, or install again with the digest of the plan, to confirm that these copies are still its own: it then updates them again`;
}

// value: what a person can do of the copies left: update them, give them to Spwn, or either.
function choices(way: string, why: Why, names: readonly string[]): readonly string[] {
    const by = byHand(way, names);
    if (by === undefined) {
        return [];
    }
    const it = names.length > 1 ? 'them' : 'it';
    const update = `To update ${it} yourself, run \`${by.update}\``;
    const give = `To give ${it} to Spwn, run \`${by.repair}\`, then apply`;
    if (why === 'seen') {
        return [update, give];
    }
    return [why === 'first' ? update : give];
}

// invariant: what an update leaves is said in one sentence for each manager and reason, however many copies it is.
export function saidLeft(left: readonly LeftCopy[]): readonly string[] {
    const old = left.filter((one) => one.why === 'unsure');
    const groups = new Map<string, LeftCopy[]>();
    for (const one of left.filter(({ why }) => why !== 'unsure')) {
        const key = `${one.way} ${one.why}`;
        groups.set(key, [...(groups.get(key) ?? []), one]);
    }
    const said = [...groups.values()].map((group) => {
        const [{ way, why } = { way: '', why: 'unknown' as const }] = group;
        const names = [...new Set(group.map((one) => one.name))];
        const plugins = [...new Set(group.map((one) => one.plugin))].join(', ');
        const several = names.length > 1;
        const reason = why === 'unsure' ? '' : whys[why][several ? 1 : 0];
        const acts = choices(way, why, names);
        const all = `${plugins}: left ${names.join(', ')}, ${reason}`;
        return [all, ...acts].join('. ');
    });
    return [...said, ...(old.length === 0 ? [] : [waits(old)])];
}

// value: what a removal says of the tools no record names, which it leaves.
export function staysSeen(seen: readonly LeftCopy[]): readonly Notice[] {
    return seen.map(({ name, plugin, way }) => ({
        plugin,
        says: `${plugin}: left ${name}, ${manual(way, name, whys.seen[0])}`,
    }));
}

// value: a package a removal leaves, by its manager and name, and what is said of it.
export type Left = Notice & { readonly pkg: string };

// value: what a removal says of the copies a move left by another manager, each only while it can be read there.
async function behind(context: Context, machine: Machine, record: Install): Promise<Left[]> {
    const left: Left[] = [];
    for (const { names, receipts, way } of record.elsewhere ?? []) {
        for (const name of names) {
            const now = await copyOf(context, machine, way, name);
            const ours = receipts.some((one) => one.name === name && one.copy === now);
            if (now !== undefined) {
                const why = manual(way, name, ours ? 'an unfinished move left it' : unknown);
                const says = `${record.plugin}: left ${name} by ${way}, ${why}`;
                left.push({ pkg: `${way}:${name}`, plugin: record.plugin, says });
            }
        }
    }
    return left;
}

export async function copies(
    context: Context,
    machine: Machine,
    record: Install,
    needed: (name: string) => boolean,
): Promise<{ readonly taken: readonly string[]; readonly stays: readonly Left[] }> {
    const { added, names, plugin, way } = record;
    const taken: string[] = [];
    const stays: Left[] = [];
    for (const name of way === 'script' ? [] : new Set([...names, ...added])) {
        const why = needed(name)
            ? 'another plugin needs it'
            : await leftBecause(context, machine, record, name);
        if (why === undefined) {
            taken.push(name);
        } else {
            stays.push({ pkg: `${way}:${name}`, plugin, says: `${plugin}: left ${name}, ${why}` });
        }
    }
    return { taken, stays: [...stays, ...(await behind(context, machine, record))] };
}

// invariant: a package one record takes back in this call is never also said to be left by another.
export function unlessTaken(left: readonly Left[], acts: readonly Act[]): readonly Notice[] {
    const gone = new Set(
        acts.flatMap(({ taking }) => taking?.names.map((name) => `${taking.record.way}:${name}`)),
    );
    return left.filter((one) => !gone.has(one.pkg)).map(({ plugin, says }) => ({ plugin, says }));
}
