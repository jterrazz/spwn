import type { AsRoot, Carried as Done, Prepared } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { way } from '../domain/method.ts';
import type { Requirement } from '../domain/record.ts';
import { names } from '../domain/steps.ts';
import { confirmed, confirming } from './confirming.ts';
import type { Confirming } from './confirming.ts';
import { still } from './exact.ts';
import { asUser } from './guarding.ts';
import { consented } from './judged.ts';
import { installs, removals } from './planning.ts';
import type { Act, Planned } from './planning.ts';
import { errorOf, read, recordsOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { lists, refreshed } from './refreshed.ts';
import type { Policies } from './resolving.ts';
import { asked, carry, onMac } from './running.ts';
import type { Carried } from './running.ts';
import { saidLeft, saidStays } from './saying.ts';
import { put, settled } from './settling.ts';
import { droppedOf } from './sighted.ts';
import { unlooked } from './terminal.ts';
import type { Beside } from './whole.ts';

// value: what the Machinefile asks of a key of this brick: the document it wants, none when the file no longer holds
// the key, and the items to take back.
export type Asked = {
    readonly wanted: readonly string[] | undefined;
    readonly gone: readonly string[];
};

function done(carried: Carried): readonly Done[] {
    return carried.changed.steps.map((step, at) => ({
        does: step.does,
        output: carried.outputs[at] ?? '',
    }));
}

type Plan = {
    readonly confirming: Confirming;
    readonly installs: readonly Act[];
    readonly begun: readonly Install[];
    readonly taking: Planned;
    // value: what the answer says too of a terminal that does not find what the plan installs.
    readonly terminal: readonly string[];
};

// invariant: apply uses the same publication, verification and removal checks as direct calls.
async function carriedOut(
    context: Context,
    handed: Handed,
    machine: Machine,
    plan: Plan & { readonly root: AsRoot },
): Promise<Awaited<ReturnType<NonNullable<Prepared['carry']>>>> {
    const [refresh, rest] = lists(plan.installs);
    consented(context, rest);
    asked(context, rest);
    const acts = [...plan.installs, ...plan.taking.acts];
    asUser(handed, acts);
    const mac = await onMac(context, handed, machine, acts);
    const given = { handed, mac, machine, root: plan.root };
    const yes = await confirmed(context, given, plan.confirming, plan.begun);
    const { begun, left } = yes;
    const ran: Done[] = yes.ran.map((act) => ({ does: act.step.does(), output: '' }));
    const refreshing = await carry(context, given, refresh);
    ran.push(...done(refreshing));
    if (refreshing.failed) {
        return [ran, refreshing.failed, left];
    }
    try {
        await still(context, machine, rest);
        await put(context, handed, begun);
        const installed = await carry(context, given, rest, begun);
        ran.push(...done(installed));
        await settled(context, given, installed);
        const took = await carry(context, given, plan.taking.acts);
        ran.push(...done(took));
        await settled(context, given, took, plan.taking);
        return [ran, undefined, [...left, ...plan.terminal]];
    } catch (error) {
        return [ran, errorOf(error), left];
    }
}

// value: what one key of the plugins asks of a plan: the plugins it wants, none when the file no longer holds it, the
// ones to take back, the plugins another key of the file installs before it, which it plans after and leaves to that
// key, the plugins another key of the file wants after it, which it never takes back, and the plugins the record of
// another key of the file lists, which that key takes back, and what the other key plans beside this one, over which
// a skill or an MCP server is held.
type Keyed = {
    readonly wanted: readonly string[] | undefined;
    readonly gone: readonly string[];
    readonly before?: readonly string[];
    readonly after?: readonly string[];
    readonly theirs?: readonly string[];
    readonly policies?: Policies;
    readonly beside?: Beside;
};

// value: a key's plan, and the plugins handed to take back that it no longer keeps: the ones it takes back, the ones
// the other key's record takes back, and the ones no record of the machine holds anymore.
type Answered = {
    readonly plan: Prepared;
    readonly dropped: readonly string[];
    // value: the plugins to take back that stay, since their managers cannot say what they hold now.
    readonly mute: readonly string[];
};

// value: the removals of a plan, each plugin taken back with its steps, none for a plugin with no step.
function removesOf(left: readonly string[], acts: readonly Act[]): Prepared['removes'] {
    return left
        .map((item) => ({
            item,
            steps: acts.filter((act) => act.plugin === item).map((act) => act.step),
        }))
        .filter((removal) => removal.steps.length > 0);
}

function ours(
    acts: readonly Act[],
    theirs: readonly string[],
    earlier: readonly Requirement[],
): readonly Act[] {
    const own = acts.filter((act) => !theirs.includes(act.plugin));
    return refreshed(
        own.map((act) => {
            const { exact } = act;
            const supplied =
                exact !== undefined &&
                earlier.some((one) => one.way === exact.way && one.names.includes(exact.name));
            return supplied ? { ...act, fresh: false } : act;
        }),
    );
}

// value: what a plan says beside its steps, without what the other key says of its own plugins (`theirs`): then of the
// tools no record names, those of the plugins a file names no longer (`left`) and those of the plugins it names. What it
// says of the copies its packages replace is said by the key that installs them, once: one that installs none, its
// packages being all the other key's, says nothing of them.
async function noticesOf(
    context: Context,
    at: { readonly handed: Handed; readonly machine: Machine },
    records: readonly Install[],
    of: {
        readonly installing: readonly Act[];
        readonly left: readonly string[];
        readonly planned: Planned;
        readonly taking: Planned;
        readonly theirs: readonly string[];
    },
): Promise<readonly string[]> {
    const mine = ({ plugin }: { readonly plugin: string }): boolean => !of.theirs.includes(plugin);
    const silent = of.installing.some((act) => act.exact !== undefined)
        ? []
        : (of.planned.besides ?? []);
    const beside = of.planned.notices.filter((one) => mine(one) && !silent.includes(one));
    const gone = await droppedOf(context, at, records, of.left);
    const stays = await saidStays(context, at.machine, gone, []);
    const seen = (of.planned.seen ?? []).filter(mine);
    return [
        ...[...beside, ...of.taking.notices, ...stays].map((one) => one.says),
        ...(await saidLeft(context, at.machine, seen)),
    ];
}

// value: what the plugins a key asks for would do, nothing when it asks for none.
async function plannedFor(
    context: Context,
    handed: Handed,
    machine: Machine,
    keyed: Keyed & { readonly records: readonly Install[] },
): Promise<Planned> {
    const { beside, policies, records, wanted } = keyed;
    return wanted !== undefined && wanted.length > 0
        ? await installs(context, handed, machine, {
              fetches: true,
              marks: true,
              named: [],
              policies,
              beside,
              records,
              wanted,
          })
        : { acts: [], needed: [], notices: [], records: [], seen: [] };
}

// invariant: both keys protect incoming requirements. The plugins key runs first, so a pack
// cannot claim something that an earlier plugin on the same machine installs.
export async function prepare(
    context: Context,
    handed: Handed,
    machine: Machine,
    keyed: Keyed,
): Promise<Answered> {
    const { gone, policies } = keyed;
    const before = keyed.before ?? [];
    const records = await recordsOf(context, handed, machine);
    const planned = await plannedFor(context, handed, machine, { ...keyed, records });
    const beside = [...before, ...(keyed.after ?? [])];
    const other = beside.length
        ? await read(context, handed, machine, { policies, requiring: true, wanted: beside })
        : [];
    const theirs = before.length ? other.map((one) => one.name) : [];
    const wantedStill = new Set([...planned.needed, ...other.map((one) => one.name)]);
    const neighbours = other.flatMap(({ name, method }) =>
        method ? [{ plugin: name, way: way(method), names: names(method) }] : [],
    );
    const incoming = [...planned.records, ...neighbours];
    const dropped = gone.filter((name) => !wantedStill.has(name));
    const left = dropped.filter((name) => !(keyed.theirs ?? []).includes(name));
    const taking = await removals(context, handed, machine, { names: left, records, incoming });
    const installing = ours(planned.acts, theirs, before.length ? neighbours : []);
    const of = { installing, left, planned, taking, theirs };
    const notices = await noticesOf(context, { handed, machine }, records, of);
    const terminal = await unlooked(context, machine, {
        names: [...planned.needed, ...beside, ...other.map((one) => one.name)],
        planned: { ...planned, acts: installing },
        wait: handed.wait,
    });
    const mine = planned.needed.filter((name) => !theirs.includes(name));
    const asking = await confirming(context, machine, records, mine);
    const plan: Plan = {
        confirming: asking,
        begun: planned.records.filter((record) => !theirs.includes(record.plugin)),
        installs: installing,
        taking,
        terminal,
    };
    const prepared: Prepared = {
        carry: async (carrying, root) => {
            try {
                return await carriedOut(carrying, handed, machine, { ...plan, root });
            } catch (error) {
                return [[], errorOf(error)];
            }
        },
        removes: removesOf(left, taking.acts),
        steps: [...asking.acts, ...plan.installs].map((act) => act.step),
        notices: [...notices, ...terminal],
    };
    const mute = (taking.mute ?? []).map((one) => one.plugin);
    return { dropped: dropped.filter((name) => !mute.includes(name)), mute, plan: prepared };
}
