import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { App, Manifest } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import { managersOf } from '../domain/method.ts';
import type { Method } from '../domain/method.ts';
import type { Needing } from '../domain/permitted.ts';
import { shared, withReceipts } from '../domain/record.ts';
import type { Requirement } from '../domain/record.ts';
import { fetchedFrom } from '../domain/steps.ts';
import { foretoldOf, needing } from './allowing.ts';
import { takenUp, worded } from './already.ts';
import { reading } from './archive.ts';
import type { Lists } from './archive.ts';
import { saidBeside } from './asides.ts';
import { ensued } from './ensuing.ts';
import type { Exact, Later } from './exact.ts';
import { bodyOf } from './fetching.ts';
import { foreseeing, readsOf } from './foreseeing.ts';
import { agentTakings } from './giving.ts';
import { created, forbids, lost } from './held.ts';
import { fetchable, judged } from './judged.ts';
import { actsOf, outranked } from './later.ts';
import { mute } from './mute.ts';
import { journaled, noted, silences } from './noting.ts';
import { occupied } from './occupied.ts';
import { promised, read } from './reading.ts';
import type { Handed } from './reading.ts';
import type { Left, LeftCopy } from './receipts.ts';
import { requirements } from './requiring.ts';
import type { Policies } from './resolving.ts';
import { rivals } from './rivals.ts';
import { saidStays } from './saying.ts';
import { sightedOf } from './sighted.ts';
import { takings } from './taking.ts';
import { stillNeeded } from './undoing.ts';
import type { Beside } from './whole.ts';

// value: a package step carries its planned version and the copies to check before a removal.
export type Act = {
    readonly plugin: string;
    readonly step: Step;
    readonly fetched: boolean;
    // value: the whole address its step fetches from, which no answer repeats.
    readonly from?: string | undefined;
    readonly exact?: Exact;
    readonly fresh?: boolean;
    readonly taking?: {
        readonly record: Install;
        readonly names: readonly string[];
        // value: the packages apt takes with them, which their install brought.
        readonly along?: readonly string[];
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
    // value: the notices of the copies of a person an install replaces or takes into use, which its answer says too.
    readonly besides?: readonly Notice[] | undefined;
    // value: the plugins it was asked for whose command a file Spwn did not install holds.
    readonly taken?: readonly Notice[] | undefined;
    // value: the notices of what stands in the place of what a tool needs or gives, which its answer says too.
    readonly stands?: readonly Notice[] | undefined;
    // value: the tools already there that no record names, which the plan leaves.
    readonly seen?: readonly LeftCopy[];
    // value: the plugins it installs whose app needs what only a person allows.
    readonly allows?: readonly Needing[];
    // value: the commands each plugin of the plan gives, by its name.
    readonly provides?: ReadonlyMap<string, readonly string[]>;
    // value: the plugins a removal leaves whole, with their records, since their managers cannot say what they hold.
    readonly mute?: readonly Notice[];
    // value: those of them a plugin that stays needs.
    readonly wanted?: readonly Notice[];
};

// value: a sentence of a plan, and the plugin it is about, empty when it is about the whole plan.
export type Notice = { readonly plugin: string; readonly says: string };

type Apped = {
    readonly name: string;
    readonly app: App;
    readonly method: Method;
    readonly runs: string;
    readonly source: string;
    readonly brings: readonly string[];
    readonly moves?: string | undefined;
    readonly forbidden?: string | undefined;
    readonly manifest: Pick<Manifest, 'why'>;
};

type Against = {
    readonly records: readonly Install[];
    readonly named: readonly string[];
    readonly fetches: boolean;
    readonly marks?: boolean;
};

// invariant: a tool the owner's own file pins, which plans no step and is said, is not Spwn's to record.
function recorded(
    { at, record }: Readonly<Record<'at' | 'record', Install | undefined>>,
    acts: readonly Act[],
    notices: readonly string[],
): Install | undefined {
    const his = at === undefined && acts.length === 0 && notices.length > 0;
    return his ? undefined : record;
}

// value: the sentences said of one plugin.
function told(plugin: string, says: readonly string[]): readonly Notice[] {
    return says.map((one) => ({ plugin, says: one }));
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
    const fetches = against.fetches && fetchable(context, changed);
    const body = await bodyOf(context, machine, one, fetches);
    const marked = changed === undefined ? {} : { changed };
    const given = { ...against, body, ...marked };
    const { acts, notices } = await actsOf(context, machine, { ...one, method }, given);
    forbids(one, acts.length > 0);
    const already = at === undefined && against.marks !== true ? there : undefined;
    const words = { already, fresh, from: fetchedFrom(method), why: one.manifest.why, ...marked };
    const besides = takenUp(one.name, at, acts, loose);
    const kept = recorded({ at, record }, acts, notices);
    return [worded(one.name, acts, words), kept, [...notices, ...left], besides];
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
        const seen: LeftCopy[] = [];
        const besides: Notice[] = [];
        const brought = new Set<string>();
        const asked = { requiring: true, wanted: given.wanted, policies: given.policies };
        const chosen = await read(context, handed, reads.machine, asked);
        const lists = foreseeing(reads, archive, { chosen, records: given.records });
        const held = await occupied(context, { ...handed, machine: reads.machine }, chosen, given);
        const notices: Notice[] = [...held.taken, ...held.given];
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
                const theirs = told(one.name, yours).map((each) => journaled(context, each));
                besides.push(...theirs);
                notices.push(...theirs, ...told(one.name, said));
                for (const each of steps.length > 0 ? managersOf(one.manifest) : []) {
                    brought.add(each);
                }
            }
        }
        const after = { ...given, acts, chosen };
        const { agented, linking, stands } = await ensued(context, handed, reads.machine, after);
        acts.push(...linking.acts);
        notices.push(...linking.notices, ...(await rivals(context, handed, after)));
        const at = { handed, lists: archive, machine: reads.machine, update: false };
        const replaced = await saidBeside(context, at, acts);
        besides.push(...replaced);
        notices.push(...replaced, ...agented.notices);
        acts.push(...agented.acts);
        const allows = await needing(context, { handed, machine: reads.machine }, chosen, acts);
        notices.push(...foretoldOf(allows), ...silences(context, await archive.stale()));
        noted(context, chosen, acts);
        const needed = chosen.map(({ name }) => name);
        const said = { besides, notices, provides: promised(chosen), seen, taken: held.taken };
        return { acts, allows, needed, records, ...said, stands: [...held.given, ...stands] };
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
    const own: Act[] = [];
    const removing: Install[] = [];
    const left: Left[] = [];
    const besides: Notice[] = [];
    const staying = given.records.filter((one) => !given.names.includes(one.plugin));
    const others = [...staying, ...(given.incoming ?? [])];
    const leaving = given.names.flatMap(
        (name) => given.records.find((one) => one.plugin === name) ?? [],
    );
    const wanted = await stillNeeded(context, handed.library, leaving, staying);
    const kept: Notice[] = [...wanted];
    for (const record of leaving.filter((one) => !wanted.some((w) => w.plugin === one.plugin))) {
        const needed = shared(record, others);
        const took = await takings(context, { handed, machine }, record, needed);
        const silent = await mute(context, machine, record, took.stays);
        if (silent !== undefined) {
            kept.push(silent);
            continue;
        }
        left.push(...took.stays);
        own.push(...took.acts);
        besides.push(...took.notices);
        const receipts = (record.receipts ?? []).filter((one) => needed(one.name));
        removing.push(withReceipts(record, receipts));
    }
    const names = given.names.filter((name) => !kept.some((one) => one.plugin === name));
    const taking = await agentTakings(context, handed, machine, { ...given, names });
    const acts = [...taking.acts, ...own];
    const says = await saidStays(context, machine, left, acts);
    return {
        acts,
        mute: kept,
        needed: [],
        notices: [...kept, ...taking.notices, ...besides, ...says],
        records: removing,
        wanted,
    };
}
