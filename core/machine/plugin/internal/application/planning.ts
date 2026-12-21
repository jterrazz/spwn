import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { App } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import { entries, managersOf, way } from '../domain/method.ts';
import type { Method } from '../domain/method.ts';
import { transition } from '../domain/record.ts';
import { names, removes, removesAsRoot } from '../domain/steps.ts';
import { reading } from './archive.ts';
import type { Lists } from './archive.ts';
import { begun } from './beginning.ts';
import type { Attempt } from './beginning.ts';
import type { Exact, Later } from './exact.ts';
import { fetched } from './fetching.ts';
import { agentActs, agentTakings, manifestOf } from './giving.ts';
import { created, forbids, inventories, inventoryOf } from './held.ts';
import { fetchable, judged } from './judged.ts';
import { actsOf } from './later.ts';
import { read } from './reading.ts';
import type { Handed } from './reading.ts';
import type { Policies } from './resolving.ts';
import { simulated } from './simulated.ts';
import { wholeOf } from './whole.ts';
import type { Beside } from './whole.ts';

// value: one step of a plan, with the plugin it is for, whether its last word is the body of a script fetched from its
// address, which is data the guard does not read as words, and, for a step that asks a manager for a name, that name
// and the version the plan named it at; the step that refreshes a manager's lists says so, and a step of a plugin a
// Machinefile's key plans again since its file changed carries the plugin's sum now (`changed`). A step that places a
// file carries its text as its last word (`data`), which the guard does not read as words either.
export type Act = {
    readonly plugin: string;
    readonly step: Step;
    readonly fetched: boolean;
    readonly exact?: Exact;
    readonly later?: Later;
    readonly refreshes?: true;
    readonly changed?: string;
    readonly data?: true;
    readonly daytime?: string;
};

// value: the steps of a plan, the records it begins or settles, every plugin read, the ones required included, and
// what the plan says with no step, each sentence naming its plugin.
export type Planned = {
    readonly acts: readonly Act[];
    readonly records: readonly Attempt[];
    readonly needed: readonly string[];
    readonly notices: readonly Notice[];
};

// value: one thing a plan says of a plugin with no step: the plugin, and the sentence.
export type Notice = { readonly plugin: string; readonly says: string };

// value: one plugin of a plan with an app, the digest of what the Library gave of it, the method chosen for the
// machine, and, for an item kept where it was installed, the manager the policy picks and what forbids the kept one.
type Apped = {
    readonly name: string;
    readonly app: App;
    readonly method: Method;
    readonly source: string;
    readonly moves?: string | undefined;
    readonly forbidden?: string | undefined;
};

// value: the records a plan is read against, the plugins named again, whether it fetches the scripts it runs: an
// install does, a plan shown before it never does (plan amendment 150 (c)); and whether it marks a recorded plugin
// whose file changed since its install instead of refusing it, as a Machinefile's key does.
type Against = {
    readonly records: readonly Install[];
    readonly named: readonly string[];
    readonly fetches: boolean;
    readonly marks?: boolean;
};

// value: the body a script fetched from its address; none for every other way, none for a plan shown before an
// install, which fetches nothing, and none for a changed plugin the night plans (`fetchable`).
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

// invariant: check the whole current method even if a settled plugin needs no steps.
// A changed source needs consent. A forbidden manager cannot run (ADR-022).
// Exact versions are read now, or after bootstrap for a deferred manager.
async function plannedOne(
    context: Context,
    machine: Machine,
    one: Apped,
    against: Against & {
        readonly lists: Lists;
        readonly inventory: ReturnType<typeof inventories>;
        readonly brought: ReadonlySet<string>;
    },
): Promise<readonly [readonly Act[], Attempt | undefined, readonly string[]]> {
    const at = against.records.find((record) => record.plugin === one.name);
    if (at === undefined && (await created(context, machine, one))) {
        return [[], undefined, []];
    }
    const { changed, plans } = judged(at, one, {
        machine: machine.name(),
        marks: against.marks ?? false,
        named: against.named,
    });
    if (!plans && names(one.method).length === 0) {
        return [[], undefined, []];
    }
    const body = await bodyFor(context, machine, one, {
        ...against,
        fetches: against.fetches && fetchable(context, changed),
    });
    const marked = changed === undefined ? {} : { changed };
    const { method, attempt } = await begun(machine, one, at, against);
    if (attempt?.checking === true) {
        return [[], attempt, []];
    }
    const { acts, notices } = await actsOf(
        context,
        machine,
        { ...one, method },
        {
            ...against,
            body,
            ...marked,
        },
    );
    forbids(one, acts.length > 0);
    return [acts.map((act) => ({ ...act, ...marked })), attempt, notices];
}

// invariant: the steps of an install of the plugins wanted and of what they require, each after what it requires, and
// the record each begins, read against the records of the machine: a recorded plugin whose source is the
// one it ran verifies the whole method and retries missing work; one whose plugin
// changed since refuses the whole plan unless named holds it, or, its file changed, the key marks it (`judged`).
// The names answered last are every plugin read, the
// ones required included; apt is asked from an archive read for this plan alone (`reading`).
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
    return await reading(context, machine, async (lists) => {
        const acts: Act[] = [];
        const records: Attempt[] = [];
        const needed: string[] = [];
        const notices: Notice[] = [];
        const brought = new Set<string>();
        const inventory = inventories(context, machine);
        const chosen = await read(context, handed, machine, {
            requiring: true,
            wanted: given.wanted,
            policies: given.policies,
        });
        for (const one of chosen) {
            needed.push(one.name);
            const { app } = one.manifest;
            if (one.method !== undefined && app !== undefined) {
                const [steps, record, said] = await plannedOne(
                    context,
                    machine,
                    { ...one, app, method: one.method },
                    { ...given, brought, inventory, lists },
                );
                acts.push(...steps);
                if (record !== undefined) {
                    records.push(record);
                }
                notices.push(...said.map((says) => ({ plugin: one.name, says })));
                for (const each of steps.length > 0 ? managersOf(one.manifest) : []) {
                    brought.add(each);
                }
            }
        }
        const agented = await agentActs(context, handed, machine, {
            accounts: given.policies?.accounts ?? [],
            read: chosen,
            records: given.records,
            whole: await wholeOf(context, handed, machine, { ...given, chosen }),
        });
        acts.push(...agented.acts);
        notices.push(...agented.notices);
        return { acts, needed, notices, records };
    });
}

// invariant: the steps that take back the plugins named that a record of the machine holds, each bounded by its
// record and read against the manager's simulation first, and the records they settle; a plugin no record holds is
// left out, since nothing says Spwn installed it.
export async function removals(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: { readonly records: readonly Install[]; readonly names: readonly string[] },
): Promise<Planned> {
    const taking = await agentTakings(context, handed, machine, given);
    const acts: Act[] = [...taking.acts];
    const removing: Attempt[] = [];
    for (const name of given.names) {
        const record = given.records.find((one) => one.plugin === name);
        if (record === undefined) {
            continue;
        }
        const others = given.records.filter(
            (other) => !removing.some((one) => one.record.plugin === other.plugin),
        );
        const inventory = await inventoryOf(context, machine, record.way);
        const { removable: taken } = transition(record, inventory, { kind: 'remove', others });
        await simulated(context, machine, record, taken);
        const manifest = await manifestOf(context, handed.library, name);
        const app = manifest?.app;
        const asRoot =
            app !== undefined && removesAsRoot(app, record.way, record.names, entries(app));
        acts.push(
            ...removes(name, record.way, taken, asRoot).map((step) => ({
                fetched: false,
                plugin: name,
                step,
            })),
        );
        removing.push({ prior: record, record, required: [], taking: taken });
    }
    return { acts, needed: [], notices: taking.notices, records: removing };
}
