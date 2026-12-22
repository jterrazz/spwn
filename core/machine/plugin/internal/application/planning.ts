import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { App } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import { managersOf, way } from '../domain/method.ts';
import type { Method } from '../domain/method.ts';
import { shared, withReceipts } from '../domain/record.ts';
import type { Requirement } from '../domain/record.ts';
import { standing } from './already.ts';
import { reading } from './archive.ts';
import type { Lists } from './archive.ts';
import type { Exact, Later } from './exact.ts';
import { fetched } from './fetching.ts';
import { foreseeing, readsOf } from './foreseeing.ts';
import { agentActs, agentTakings } from './giving.ts';
import { created, forbids, lost } from './held.ts';
import { fetchable, judged } from './judged.ts';
import { actsOf, outranked } from './later.ts';
import { noted } from './noting.ts';
import { read } from './reading.ts';
import type { Handed } from './reading.ts';
import type { Left, LeftCopy } from './receipts.ts';
import { requirements } from './requiring.ts';
import type { Policies } from './resolving.ts';
import { alreadyHis, saidStays } from './saying.ts';
import { sightedOf } from './sighted.ts';
import { takings } from './taking.ts';
import { wholeOf } from './whole.ts';
import type { Beside } from './whole.ts';

// value: a package step carries its planned version and the copies to check before a removal.
export type Act = {
    readonly plugin: string;
    readonly step: Step;
    readonly fetched: boolean;
    readonly exact?: Exact;
    readonly fresh?: boolean;
    readonly taking?: {
        readonly record: Install;
        readonly names: readonly string[];
        // value: the copy that takes its place, which has to stand when this one goes.
        readonly instead?: { readonly way: string; readonly names: readonly string[] };
    };
    readonly later?: Later;
    readonly refreshes?: true;
    readonly changed?: string;
    readonly data?: true;
    readonly daytime?: string;
};

export type Planned = {
    readonly acts: readonly Act[];
    readonly records: readonly Install[];
    readonly needed: readonly string[];
    readonly notices: readonly Notice[];
    // value: the tools already there that no record names, which the plan leaves.
    readonly seen?: readonly LeftCopy[];
    // value: the notices of the copies of a person an install uses, which its answer says too.
    readonly besides?: readonly Notice[] | undefined;
};

// value: a sentence of a plan, and the plugin it is about, empty when it is about the whole plan.
export type Notice = { readonly plugin: string; readonly says: string };

type Apped = {
    readonly name: string;
    readonly app: App;
    readonly method: Method;
    readonly source: string;
    readonly brings: readonly string[];
    readonly moves?: string | undefined;
    readonly forbidden?: string | undefined;
};

type Against = {
    readonly records: readonly Install[];
    readonly named: readonly string[];
    readonly fetches: boolean;
    readonly marks?: boolean;
};

async function bodyFor(
    context: Context,
    machine: Machine,
    one: Apped,
    against: Against,
): Promise<string> {
    const { script } = one.method;
    if (way(one.method) !== 'script' || (script?.run ?? '') !== '') {
        return '';
    }
    return against.fetches ? await fetched(context, machine, one.name, script?.url ?? '') : '';
}

// invariant: a tool the owner's own file pins, which plans no step and is said, is not Spwn's to record.
function recorded(
    { at, record }: Readonly<Record<'at' | 'record', Install | undefined>>,
    acts: readonly Act[],
    notices: readonly string[],
): Install | undefined {
    const his = at === undefined && acts.length === 0 && notices.length > 0;
    return his ? undefined : record;
}

// value: the steps of a plugin with the words of what is there, as the inventory says it.
function worded(
    one: Apped,
    acts: readonly Act[],
    of: Pick<Parameters<typeof standing>[2], 'already' | 'fresh'> & { readonly changed?: string },
): readonly Act[] {
    const { already, changed, fresh } = of;
    return acts.map((act) => ({
        ...act,
        ...(changed === undefined ? {} : { changed }),
        ...(act.exact ? standing(act.step, act.exact, { already, fresh, plugin: one.name }) : {}),
    }));
}

// value: a sentence for each version of a person the steps of a first install take into use.
function takenUp(
    one: Apped,
    at: Install | undefined,
    acts: readonly Act[],
    loose: ((name: string, version: string) => boolean) | undefined,
): readonly string[] {
    return (at === undefined ? acts : []).flatMap(({ exact }) =>
        exact !== undefined && loose?.(exact.name, exact.version) === true
            ? [alreadyHis(one.name, exact)]
            : [],
    );
}

type PlannedOne = readonly [
    acts: readonly Act[],
    record: Install | undefined,
    says: readonly string[],
    besides: readonly string[],
];

// invariant: retry the missing requirements of the current method, even if an old row looks settled.
// A deferred manager can first report inventory after its bootstrap.
async function plannedOne(
    context: Context,
    machine: Machine,
    one: Apped,
    against: Against & {
        readonly lists: Lists;
        readonly brought: ReadonlySet<string>;
        readonly earlier: readonly Install[];
    },
): Promise<PlannedOne> {
    const at = against.records.find((record) => record.plugin === one.name);
    if (at === undefined && (await created(context, machine, one))) {
        return [[], undefined, [], []];
    }
    const { changed, plans } = judged(at, one, {
        lost: at !== undefined && (await lost(context, machine, one)),
        machine: machine.name(),
        marks: against.marks ?? false,
        named: against.named,
    });
    // invariant: a first APT plan checks archive access before inventory. A retry may need no archive.
    if (at === undefined && one.method.manager === 'apt') {
        await against.lists.options(context, one.name);
    }
    const { record, method, fresh, left, loose, there } = await requirements(
        context,
        machine,
        one,
        {
            ...against,
            at,
            plans,
        },
    );
    if (method === undefined) {
        return [[], record, [...(await outranked(context, machine, one)), ...left], []];
    }
    const body = await bodyFor(context, machine, one, {
        ...against,
        fetches: against.fetches && fetchable(context, changed),
    });
    const marked = changed === undefined ? {} : { changed };
    const given = { ...against, body, ...marked };
    const { acts, notices } = await actsOf(context, machine, { ...one, method }, given);
    forbids(one, acts.length > 0);
    const already = at === undefined && against.marks !== true ? there : undefined;
    const steps = worded(one, acts, { ...marked, already, fresh });
    const besides = takenUp(one, at, acts, loose);
    return [steps, recorded({ at, record }, acts, notices), [...notices, ...left], besides];
}

export async function installs(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: Against & {
        readonly wanted: readonly string[];
        readonly policies?: Policies | undefined;
        readonly beside?: Beside | undefined;
    },
): Promise<Planned> {
    const reads = readsOf(context, machine);
    return await reading(context, machine, async (archive) => {
        const acts: Act[] = [];
        const records: Install[] = [];
        const notices: Notice[] = [];
        const seen: LeftCopy[] = [];
        const besides: Notice[] = [];
        const brought = new Set<string>();
        const chosen = await read(context, handed, reads.machine, {
            requiring: true,
            wanted: given.wanted,
            policies: given.policies,
        });
        const lists = foreseeing(reads, archive, { chosen, records: given.records });
        for (const one of chosen) {
            const { app } = one.manifest;
            const there = await sightedOf(context, reads.machine, [one], { ...given, brought });
            seen.push(...there);
            if (one.method !== undefined && app !== undefined && there.length === 0) {
                const [steps, record, said, yours] = await plannedOne(
                    context,
                    reads.machine,
                    { ...one, app, brings: managersOf(one.manifest), method: one.method },
                    { ...given, brought, lists, earlier: records },
                );
                acts.push(...steps);
                records.push(...(record === undefined ? [] : [record]));
                const theirs = yours.map((says) => ({ plugin: one.name, says }));
                besides.push(...theirs);
                notices.push(...theirs, ...said.map((says) => ({ plugin: one.name, says })));
                for (const each of steps.length > 0 ? managersOf(one.manifest) : []) {
                    brought.add(each);
                }
            }
        }
        const agented = await agentActs(context, handed, reads.machine, {
            accounts: given.policies?.accounts ?? [],
            read: chosen,
            records: given.records,
            whole: await wholeOf(context, handed, reads.machine, { ...given, chosen }),
        });
        acts.push(...agented.acts);
        notices.push(...agented.notices);
        const stale = await archive.stale();
        notices.push(...stale.map((says) => ({ plugin: '', says })));
        noted(context, chosen, acts);
        const needed = chosen.map((one) => one.name);
        return { acts, besides, needed, notices, records, seen };
    });
}

// invariant: a record that leaves keeps the receipts of what others need until they pass on (`inherited`).
export async function removals(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: {
        readonly records: readonly Install[];
        readonly names: readonly string[];
        readonly incoming?: readonly Requirement[];
    },
): Promise<Planned> {
    const taking = await agentTakings(context, handed, machine, given);
    const acts: Act[] = [...taking.acts];
    const removing: Install[] = [];
    const notices = [...taking.notices];
    const left: Left[] = [];
    const others = [
        ...given.records.filter((one) => !given.names.includes(one.plugin)),
        ...(given.incoming ?? []),
    ];
    const leaving = given.names.flatMap(
        (name) => given.records.find((one) => one.plugin === name) ?? [],
    );
    for (const record of leaving) {
        const needed = shared(record, others);
        const took = await takings(context, { handed, machine }, record, needed);
        left.push(...took.stays);
        acts.push(...took.acts);
        const kept = (record.receipts ?? []).filter((one) => needed(one.name));
        removing.push(withReceipts(record, kept));
    }
    notices.push(...(await saidStays(context, machine, left, acts)));
    return { acts, needed: [], notices, records: removing };
}
