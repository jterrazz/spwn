import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { unsure } from '../domain/record.ts';
import type { Exact } from './exact.ts';
import { copyOf, evident } from './identity.ts';
import type { Act } from './planning.ts';
import type { Why } from './saying.ts';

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

// invariant: a receipt that cannot be read is said so, and never as a copy that changed.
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
): Promise<undefined | Why> {
    const why = await whyLeft(context, machine, record, name);
    if (why !== undefined) {
        return why === 'unsure' ? 'unknown' : why;
    }
    return record.receipts?.find((one) => one.name === name)?.confirmed === true
        ? 'confirmed'
        : undefined;
}

// value: a copy an update leaves, by the plugin that names it and its manager, and why.
export type LeftCopy = {
    readonly name: string;
    readonly plugin: string;
    readonly way: string;
    readonly why: Why;
};

// value: a package a removal leaves, and whether it is a copy a move left by another manager.
export type Left = LeftCopy & { readonly moved?: true };

// value: what a removal says of the copies a move left by another manager, each only while it can be read there.
async function behind(context: Context, machine: Machine, record: Install): Promise<Left[]> {
    const left: Left[] = [];
    for (const { names, receipts, way } of record.elsewhere ?? []) {
        for (const name of names) {
            const now = await copyOf(context, machine, way, name);
            const ours = receipts.some((one) => one.name === name && one.copy === now);
            if (now !== undefined) {
                const why = ours ? 'unfinished' : 'unknown';
                left.push({ moved: true, name, plugin: record.plugin, way, why });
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
        const why = needed(name) ? 'needed' : await leftBecause(context, machine, record, name);
        if (why === undefined) {
            taken.push(name);
        } else {
            stays.push({ name, plugin, way, why });
        }
    }
    return { taken, stays: [...stays, ...(await behind(context, machine, record))] };
}
