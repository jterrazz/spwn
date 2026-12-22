import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { sourceChanged, stepFailed } from '../../contract/modes.ts';
import { managersOf, way } from '../domain/method.ts';
import { providerOf, sameName } from '../domain/providers/registry.ts';
import { installs, names, updates } from '../domain/steps.ts';
import { reading, refreshingAnew } from './archive.ts';
import type { Lists } from './archive.ts';
import { saidBeside } from './asides.ts';
import { acted, exactly } from './exact.ts';
import { fetched } from './fetching.ts';
import { lost } from './held.ts';
import { journaled } from './noting.ts';
import type { Act, Notice } from './planning.ts';
import { errorOf, read } from './reading.ts';
import type { Handed } from './reading.ts';
import type { LeftCopy } from './receipts.ts';
import { owned } from './sharing.ts';

// value: what an update of one record reads: the brick's handed ports, the machine, and the lists apt is asked from.
type At = { readonly handed: Handed; readonly machine: Machine; readonly lists: Lists };

// value: what an update says of a manager taken off the machine since Spwn installed it; none for any other plugin.
export async function goneOf(
    context: Context,
    machine: Machine,
    one: Awaited<ReturnType<typeof read>>[number],
): Promise<string | undefined> {
    const brings = managersOf(one.manifest);
    const { method, name } = one;
    return method !== undefined && (await lost(context, machine, { brings, method, name }))
        ? `${name}: ${brings.join(' and ')} is no longer on the machine, and an update never brings it back: an apply does`
        : undefined;
}

// invariant: an update moves what is on the machine: a manager taken off it is left for an apply to bring back, and
// its script is not even fetched.
export async function unlessGone(
    context: Context,
    handed: Handed,
    machine: Machine,
    records: readonly Install[],
): Promise<{ readonly here: readonly Install[]; readonly left: readonly Notice[] }> {
    const here: Install[] = [];
    const left: Notice[] = [];
    for (const record of records) {
        const wanted = record.way === 'script' ? [record.plugin] : [];
        const chosen = wanted.length
            ? await read(context, handed, machine, { requiring: false, wanted })
            : [];
        const one = chosen.at(-1);
        const says = one === undefined ? undefined : await goneOf(context, machine, one);
        if (says === undefined) {
            here.push(record);
        } else {
            left.push({ plugin: record.plugin, says });
        }
    }
    return { here, left };
}

// invariant: the steps that update one record by the manager it was installed by, for the names it holds, each at the
// version its manager holds it at; a plugin changed since its install (a byte of its file, or of a file it takes from
// the store) refuses the update first, and so does a name its manager no longer holds as exactly one package of that
// name. A script fetched from its address is fetched again and runs, as its maker's installer updates what it
// installed when run again; its step names its address as an install's does, and no body is recorded or compared
// (DECISIONS of 2026-12-14, the orchestrator's arbitration (b) on S4). A script written in its plugin is asked nothing.
async function updated(context: Context, at: At, record: Install): Promise<readonly Act[]> {
    const { handed, lists, machine } = at;
    const chosen = await read(context, handed, machine, {
        requiring: false,
        wanted: [record.plugin],
    });
    const one = chosen.at(-1);
    const app = one?.manifest.app;
    if (one?.method === undefined || app === undefined) {
        return [];
    }
    if (one.source !== record.source) {
        throw sourceChanged.of(record.plugin);
    }
    const { script } = one.method;
    if (record.way === 'script' && way(one.method) === 'script' && script !== undefined) {
        if (script.run !== undefined) {
            return [];
        }
        const body = await fetched(context, machine, one.name, script.url ?? '');
        return installs(one.name, app, one.method, {
            body,
            held: new Map(),
            source: one.source,
        }).map((step) => ({ fetched: true, from: script.url, plugin: one.name, step }));
    }
    const has = (name: string) => record.names.some((own) => sameName(record.way, own, name));
    if (!names(one.method).every(has)) {
        throw stepFailed.of(
            `${record.plugin}: incomplete install record, run plugins install again`,
        );
    }
    const held = await exactly(
        context,
        machine,
        { lists, plugin: record.plugin, way: record.way },
        record.names,
    );
    return acted(one.name, updates(one.name, app, one.method, { held, names: record.names }), {
        fetched: false,
        held,
        names: record.names,
        way: record.way,
    });
}

// value: whether a manager asks its index over the network, so one night it may not be heard.
function distant(one: Install): boolean {
    return providerOf(one.way)?.globals !== undefined;
}

// value: what an update runs, what it leaves, and what it says of the copies its steps replace besides their own.
type Updates = {
    readonly acts: readonly Act[];
    readonly besides: readonly Notice[];
    readonly left: readonly LeftCopy[];
};

// value: the steps of each record, the plugins not heard, and the copies left. With `apart`, a plugin whose index is not
// heard is left, and said, and the others go on; its copies are looked at only then: a night with nothing newer says
// nothing.
async function each(
    context: Context,
    at: At & { readonly apart?: boolean },
    records: readonly Install[],
): Promise<readonly [readonly Act[], readonly Notice[], readonly LeftCopy[]]> {
    const mine = at.apart === true ? { left: [], records } : await owned(context, at, records);
    const all: Act[] = [];
    const copies = [...mine.left];
    const unheard: Notice[] = [];
    for (const record of mine.records) {
        try {
            all.push(...(await updated(context, at, record)));
        } catch (error) {
            if (at.apart !== true || !distant(record)) {
                throw error;
            }
            const theirs = await owned(context, at, [record]);
            const says = `${errorOf(error).message}; left as it is`;
            copies.push(...theirs.left);
            unheard.push(...theirs.records.map(({ plugin }) => ({ plugin, says })));
        }
    }
    return [all, unheard, copies];
}

// invariant: the steps of an update of each record given, in their order, every apt name read from one archive of the
// update's own (`reading`), a source found silent asked again: an update is where a person asks for what is new. Its
// plan reads as it does, so what the plan showed is what runs. Those the update runs (`sifted`) are asked of the same
// archive for what else they replace. A copy that is no longer Spwn's is known before its manager is asked.
export async function updatedAll(
    context: Context,
    at: Pick<At, 'handed' | 'machine'> & { readonly apart?: boolean },
    records: readonly Install[],
    sifted: (acts: readonly Act[]) => Promise<Omit<Updates, 'besides'>>,
): Promise<Updates> {
    return await reading(
        context,
        at.machine,
        async (lists) => {
            const [all, unheard, copies] = await each(context, { ...at, lists }, records);
            const { acts, left } = await sifted(all);
            const beside = await saidBeside(context, { ...at, lists, update: true }, acts);
            return {
                acts,
                besides: [...unheard.map((one) => journaled(context, one)), ...beside],
                left: [...copies, ...left],
            };
        },
        refreshingAnew,
    );
}
