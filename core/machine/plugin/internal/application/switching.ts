import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as failureOf } from '../../../../kernel/failure/failure.ts';
import type { App } from '../../../../plugin/manifest.ts';
import type { Changed, Install } from '../../contract/documents.ts';
import { stepFailed } from '../../contract/modes.ts';
import { way } from '../domain/method.ts';
import type { Method } from '../domain/method.ts';
import { shared } from '../domain/record.ts';
import { installs, names } from '../domain/steps.ts';
import { acted, afresh, still } from './exact.ts';
import { inventoryOf } from './held.ts';
import { inherited } from './inheriting.ts';
import { accountOf, programOf } from './later.ts';
import type { Act } from './planning.ts';
import type { Handed } from './reading.ts';
import { heldBefore, unlessTaken } from './receipts.ts';
import { refreshed } from './refreshed.ts';
import { run } from './running.ts';
import { put, save, settled } from './settling.ts';
import { takings } from './taking.ts';

type At = { readonly handed: Handed; readonly machine: Machine };

export type Moving = {
    readonly app: App;
    readonly old: Install;
    readonly records: readonly Install[];
    readonly source: string;
    readonly to: Method;
};

// value: the record of the copy to come, kept in this memory alone until it is whole: the machine's record still names
// the copy the person uses.
function drafted(handed: Handed): {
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
        put: async (_context: Context, record: Install) => {
            row = record;
            await Promise.resolve();
        },
    };
    return { handed: { ...handed, records }, row: () => row };
}

// value: a failed step of a move, with what stands now: the copy the person had, and what the move already brought.
function standing(old: Install, by: string, row: Install | undefined, error: unknown): unknown {
    if (failureOf(error)?.mode.code !== stepFailed.code) {
        return error;
    }
    const brought = (row?.receipts ?? [])
        .map((one) => one.name)
        .filter((name) => old.way !== by || !old.names.includes(name));
    const beside =
        brought.length === 0 ? '' : `, and ${brought.join(', ')} by ${by} was installed beside it`;
    return stepFailed.because(
        `${old.plugin}: the copy installed by ${old.way} is untouched${beside}`,
        error,
    );
}

// value: the receipts of the old copy the plugin leaves behind, written on the records of the plugins that need them.
async function passedOn(
    context: Context,
    at: At,
    old: Install,
    kept: (name: string) => boolean,
): Promise<void> {
    const receipts = (old.receipts ?? []).filter((one) => !kept(one.name));
    const { heirs } = await inherited(context, at, { ...old, receipts }, []);
    for (const heir of heirs) {
        await save(context, at.handed, heir);
    }
}

// value: the steps that bring the new copy of a move, and its record as it begins.
async function bringing(
    context: Context,
    { machine }: At,
    moving: Moving,
): Promise<{ readonly acts: readonly Act[]; readonly started: Install }> {
    const { app, old, source, to } = moving;
    const { plugin } = old;
    const by = way(to);
    const inventory = await inventoryOf(context, machine, by);
    const missing = names(to).filter((name) => !inventory.installed(name));
    const method = { ...to, names: missing };
    const held = await afresh(context, machine, { plugin, way: by }, missing);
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
    return {
        acts: acted(plugin, steps, { fetched: false, held, names: missing, way: by }),
        started: {
            ...(old.way === by ? old : { added: [], machine: old.machine, plugin }),
            before: heldBefore({ names: names(to), way: by }, old, inventory),
            begun: true,
            names: names(to),
            source,
            way: by,
        },
    };
}

async function installed(context: Context, at: At, moving: Moving): Promise<Changed> {
    const { handed, machine } = at;
    const { old, to } = moving;
    const by = way(to);
    const { acts, started } = await bringing(context, at, moving);
    const draft = drafted(handed);
    try {
        const carried = await run(context, draft.handed, machine, {
            acts: refreshed(acts),
            records: [started],
            begun: async () => {
                await put(context, draft.handed, [started]);
            },
            ready: async () => {
                await still(context, machine, acts);
            },
        });
        const changed = await settled(context, { handed: draft.handed, machine }, carried);
        await passedOn(context, at, old, (name) => old.way === by && names(to).includes(name));
        await save(context, handed, { ...started, ...draft.row(), begun: false });
        return changed;
    } catch (error) {
        throw standing(old, by, draft.row(), error);
    }
}

// value: the steps that take the old copy back, and what of it stays.
async function leaving(context: Context, at: At, { old, records, to }: Moving) {
    const others = shared(
        old,
        records.filter((one) => one.plugin !== old.plugin),
    );
    const kept = (name: string) => old.way === way(to) && names(to).includes(name);
    const { acts, stays } = await takings(context, at, old, (name) => kept(name) || others(name));
    const notices = unlessTaken(
        stays.filter((one) => !kept(one.pkg.slice(one.pkg.indexOf(':') + 1))),
        acts,
    ).map((one) => one.says);
    return { acts, notices };
}

// value: what a move would do, in its order: the new copy brought, then the old one taken back.
export async function foreseen(context: Context, at: At, moving: Moving) {
    const { acts, notices } = await leaving(context, at, moving);
    const brought = await bringing(context, at, moving);
    return { acts: [...refreshed(brought.acts), ...acts], notices };
}

// invariant: a move removes nothing before the new copy is installed, seen on the machine and recorded. What it would
// take back is judged first, so a removal the manager refuses stops the move before anything runs, and each copy is
// checked once more by its receipt just before its removal. A package another plugin needs stays, and its receipt passes
// to that plugin before the record names the new copy.
export async function switched(context: Context, at: At, moving: Moving): Promise<Changed> {
    const { handed, machine } = at;
    const { old, to } = moving;
    const { acts, notices } = await leaving(context, at, moving);
    const changed = await installed(context, at, moving);
    const carried = await run(context, handed, machine, {
        acts,
        begun: async () => {
            await Promise.resolve();
        },
        ready: async () => {
            await Promise.resolve();
        },
    }).catch((error: unknown) => {
        throw stepFailed.because(leftOver(old, way(to)), error);
    });
    if (carried.failed) {
        throw carried.unsupervised
            ? carried.failed
            : stepFailed.because(leftOver(old, way(to)), carried.failed);
    }
    return {
        ...changed,
        steps: [...changed.steps, ...carried.changed.steps],
        ...(notices.length === 0 ? {} : { notices }),
    };
}

function leftOver(old: Install, by: string): string {
    return `${old.plugin}: installed by ${by}, and its copy by ${old.way} is still there`;
}
