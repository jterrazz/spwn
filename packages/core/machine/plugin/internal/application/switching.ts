import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { App } from '../../../../plugin/manifest.ts';
import type { Changed, Install } from '../../contract/documents.ts';
import { way } from '../domain/method.ts';
import type { Method } from '../domain/method.ts';
import { shared, withReceipts } from '../domain/record.ts';
import type { Receipt } from '../domain/record.ts';
import { installs, names } from '../domain/steps.ts';
import { afresh } from './afresh.ts';
import { alone, besides, foundAgain, leaving, without } from './elsewhere.ts';
import type { Copies } from './elsewhere.ts';
import { acted, still } from './exact.ts';
import { inventoryOf } from './held.ts';
import { inherited } from './inheriting.ts';
import { accountOf, programOf } from './later.ts';
import { keptNew } from './oldest.ts';
import type { Need } from './oldest.ts';
import type { Handed } from './reading.ts';
import { heldBefore } from './receipts.ts';
import { refreshed } from './refreshed.ts';
import { run } from './running.ts';
import { saidStays } from './saying.ts';
import { put, save, settled } from './settling.ts';
import { namesOf, stopped, unfinished } from './stopping.ts';
import { takings } from './taking.ts';

type At = { readonly handed: Handed; readonly machine: Machine };

export type Moving = {
    readonly app: App;
    // value: what the installed plugins need of the Node it gives, empty when it gives none.
    readonly needs: readonly Need[];
    readonly old: Install;
    readonly records: readonly Install[];
    readonly runs: string;
    // value: what is said of the Node it needs, when a shell of the machine did not answer.
    readonly says: readonly string[];
    readonly source: string;
    readonly to: Method;
};

// value: the record of the copy to come, kept in this memory alone until it is whole: the machine's record still names
// the copy the person uses.
function drafted(
    handed: Handed,
    plugin: string,
): {
    readonly handed: Handed;
    readonly row: () => Install | undefined;
} {
    let row: Install | undefined;
    const records = {
        ...handed.records,
        forget: async () => {
            row = undefined;
            await Promise.resolve();
        },
        put: async (context: Context, record: Install) => {
            if (record.plugin === plugin) {
                row = record;
            } else {
                await handed.records.put(context, record);
            }
        },
    };
    return { handed: { ...handed, records }, row: () => row };
}

// value: the receipts of the old copy the plugin leaves behind, written on the records of the plugins that need them.
async function passedOn(
    context: Context,
    at: At,
    old: Install,
    kept: (name: string) => boolean,
): Promise<void> {
    const receipts = (old.receipts ?? []).filter((one) => !kept(one.name));
    const { heirs } = await inherited(
        context,
        at,
        { ...old, names: old.names.filter((name) => !kept(name)), receipts },
        [],
    );
    for (const heir of heirs) {
        await save(context, at.handed, heir);
    }
}

type Installed = {
    readonly changed: Changed;
    readonly row: Install;
    readonly says: readonly string[];
};

// value: the record of the copy to come, before any of its steps ran.
function startedOf(
    { old, runs, source, to }: Moving,
    given: {
        readonly before: readonly string[];
        readonly behind: Copies;
        readonly receipts: readonly Receipt[];
    },
): Install {
    const by = way(to);
    const same = old.way === by;
    const receipts = [...(same ? (old.receipts ?? []) : []), ...given.receipts];
    const plain: Install = {
        ...(same ? old : { added: [], machine: old.machine, plugin: old.plugin }),
        before: given.before,
        begun: true,
        names: names(to),
        runs,
        source,
        way: by,
        ...(old.elsewhere === undefined ? {} : { elsewhere: old.elsewhere }),
    };
    const known = receipts.length === 0 ? plain : withReceipts(plain, receipts);
    return besides(besides(known, { names: [], receipts: [], way: by }), given.behind);
}

// value: the steps that bring the new copy of a move, the names they bring, what the machine holds of it already, and
// the sources that were not asked for it.
async function bringing(context: Context, { machine }: At, moving: Moving) {
    const { app, needs, old, source, to } = moving;
    const { plugin } = old;
    const by = way(to);
    const inventory = await inventoryOf(context, machine, by);
    const missing = names(to).filter((name) => !inventory.installed(name));
    const present = names(to).filter(inventory.installed);
    const found = await foundAgain(context, machine, old, { present, way: by });
    const method = { ...to, names: missing };
    const { held, stale } = await afresh(context, machine, { plugin, way: by }, missing);
    const steps =
        missing.length === 0
            ? []
            : installs(plugin, app, method, {
                  body: '',
                  held,
                  source,
                  program: await programOf(context, machine, method),
                  user: await accountOf(context, machine, method),
              });
    const acts = acted(plugin, steps, { fetched: false, held, names: missing, way: by });
    if (needs.length > 0) {
        const there =
            missing.length === 0
                ? await afresh(context, machine, { plugin, way: by }, present)
                : undefined;
        const version = acts.find((act) => act.exact !== undefined)?.exact?.version;
        keptNew(plugin, version ?? [...(there?.held.values() ?? [])][0], needs);
    }
    const before = heldBefore({ names: names(to), way: by }, old, inventory);
    return { acts, before, found, missing, stale };
}

async function installed(
    context: Context,
    at: At,
    moving: Moving,
    behind: Copies,
): Promise<Installed> {
    const { handed, machine } = at;
    const { old, to } = moving;
    const by = way(to);
    const { acts, before, found, missing } = await bringing(context, at, moving);
    const started = startedOf(moving, { before, behind, receipts: found.receipts });
    const draft = drafted(handed, old.plugin);
    try {
        const carried = await run(context, draft.handed, machine, {
            acts: refreshed(acts),
            records: [started],
            begun: async () => {
                await put(context, draft.handed, [started]);
                if (missing.length > 0) {
                    await save(
                        context,
                        handed,
                        besides(old, { names: missing, receipts: [], way: by }),
                    );
                }
            },
            ready: async () => {
                await still(context, machine, acts);
            },
        });
        const changed = await settled(context, { handed: draft.handed, machine }, carried);
        await passedOn(context, at, old, (name) => old.way === by && names(to).includes(name));
        const row = { ...started, ...draft.row(), begun: false };
        await save(context, handed, row);
        return { changed, row, says: found.says };
    } catch (error) {
        throw await stopped(context, at, { by, missing, old }, { error, row: draft.row() });
    }
}

// value: the steps that take the old copy back, the names the move leaves there, and what says why each other one stays.
async function takingBack(context: Context, at: At, { old, records, to }: Moving) {
    const others = shared(
        old,
        records.filter((one) => one.plugin !== old.plugin),
    );
    const kept = (name: string) => old.way === way(to) && names(to).includes(name);
    const leaves = (name: string) => kept(name) || others(name);
    const { acts, notices, stays } = await takings(context, at, alone(old), leaves);
    const staying = async (): Promise<readonly string[]> => {
        const left = stays.filter((one) => !kept(one.name));
        const said = await saidStays(context, at.machine, left, acts);
        return [...notices, ...said].map((one) => one.says);
    };
    return { acts, leaves, staying };
}

// value: what a move would do, in its order: the new copy brought, then the old one taken back, and what it says of the
// sources it did not ask.
export async function foreseen(context: Context, at: At, moving: Moving) {
    const { acts, staying } = await takingBack(context, at, moving);
    const brought = await bringing(context, at, moving);
    return {
        acts: [...refreshed(brought.acts), ...acts],
        notices: [...moving.says, ...brought.found.says, ...(await staying()), ...brought.stale],
    };
}

// invariant: a move removes nothing before the new copy is installed, seen on the machine and recorded. What it would
// take back is judged first, so a removal the manager refuses stops the move before anything runs, and each copy is
// checked once more by its receipt just before its removal. A package another plugin needs stays, and its receipt passes
// to that plugin before the record names the new copy.
export async function switched(context: Context, at: At, moving: Moving): Promise<Changed> {
    const { handed, machine } = at;
    const { old, to } = moving;
    const { acts, leaves, staying } = await takingBack(context, at, moving);
    const { changed, row, says } = await installed(context, at, moving, leaving(old, leaves));
    const instead = { names: names(to), way: way(to) };
    const replacing = acts.map((act) =>
        act.taking === undefined ? act : { ...act, taking: { ...act.taking, instead } },
    );
    const taken = namesOf(acts);
    const { carried, error } = await run(context, handed, machine, {
        acts: replacing,
        begun: async () => {
            await Promise.resolve();
        },
        ready: async () => {
            await Promise.resolve();
        },
    })
        .then((done) => ({ carried: done, error: done.failed }))
        .catch((error_: unknown) => ({ carried: undefined, error: error_ }));
    const already =
        error === undefined
            ? []
            : [await unfinished(context, at, { acts, instead, old }, { carried, error })];
    // invariant: the move is done here. A row that still names the copy just removed only makes a later answer look for it.
    if (taken.length > 0) {
        await save(context, handed, without(row, old.way, new Set(taken))).catch(() => undefined);
    }
    const notices = [...moving.says, ...says, ...already, ...(await staying())];
    return {
        ...changed,
        steps: [...changed.steps, ...(carried?.changed.steps ?? [])],
        ...(notices.length === 0 ? {} : { notices }),
    };
}
