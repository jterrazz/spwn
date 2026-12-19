import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { App } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import { entries, managersOf, way } from '../domain/method.ts';
import type { Method } from '../domain/method.ts';
import { again, begin, removal } from '../domain/record.ts';
import type { Record } from '../domain/record.ts';
import { asked, names, removes, removesAsRoot } from '../domain/steps.ts';
import { reading } from './archive.ts';
import type { Lists } from './archive.ts';
import type { Exact, Later } from './exact.ts';
import { fetched } from './fetching.ts';
import { agentActs, agentTakings, manifestOf } from './giving.ts';
import { created, forbids, heldOf, inventoryOf } from './held.ts';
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

// value: the current method's requirements and ownership before this plan. Both travel with the plan alone,
// since the durable record includes historical names and tentative additions.
export type Progress = {
    readonly required: readonly string[];
    readonly prior: readonly string[];
};

// value: the steps of a plan, the records it begins or settles, every plugin read, the ones required included, and
// what the plan says with no step, each sentence naming its plugin.
export type Planned = {
    readonly progress?: ReadonlyMap<string, Progress>;
    readonly acts: readonly Act[];
    readonly records: readonly Install[];
    readonly needed: readonly string[];
    readonly notices: readonly Notice[];
};

// value: one thing a plan says of a plugin with no step: the plugin, and the sentence.
export type Notice = { readonly plugin: string; readonly says: string };

export function recordOf(install: Install): Record {
    return { added: install.added, names: install.names, plugin: install.plugin };
}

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

// value: the record an install of one plugin begins, from what the machine holds now, over the record it had, whose
// versions it keeps until the settle reads them again once the steps ran. After a partial settle, plan only the
// packages still absent. A killed guard left all names in the record without a read, so repeat every step then.
async function begun(
    context: Context,
    machine: Machine,
    one: Apped,
    at: Install | undefined,
): Promise<{ readonly record?: Install; readonly method: Method }> {
    const by = way(one.method);
    const base = {
        begun: true,
        machine: machine.name(),
        plugin: one.name,
        source: one.source,
        way: by,
    };
    const { script } = one.method;
    if (by === 'script' && script !== undefined) {
        return { method: one.method, record: { ...base, added: [], names: [asked(script)] } };
    }
    const asking = names(one.method);
    if (asking.length === 0) {
        return { method: one.method };
    }
    const { installed, known } = await inventoryOf(context, machine, by, asking);
    const record = begin(one.name, asking, known);
    const whole = at === undefined ? record : again(recordOf(at), record);
    const versions = (at?.versions ?? []).filter((each) => whole.names.includes(each.name));
    const partial =
        at?.begun === true &&
        at.source === one.source &&
        asking.some((name) => !at.names.includes(name));
    return {
        method: partial
            ? { ...one.method, names: asking.filter((name) => !installed(name)) }
            : one.method,
        record: {
            ...base,
            added: whole.added,
            names: whole.names,
            ...(versions.length === 0 ? {} : { versions }),
        },
    };
}

// invariant: one plugin's steps and the record it begins, as `judged` reads its record: none for a script no record
// holds whose path it creates is on the machine (`created`), none for one whose settled record holds the app
// it would run, missing steps for a partial install, every step for one cut short without a read or named
// again, every step marked for one a Machinefile's key plans again since its file changed, and otherwise a refusal of
// the whole plan. Before a step is planned, its manager says it holds exactly one package of each name the method
// asks, and the step names it at that version; a name it does not hold so refuses the whole plan. A manager other than apt that
// an earlier plugin of the same plan installs (`brought`) is not asked yet, since it may not be on the machine: its
// step is named as checked once that manager is installed, and asks it at the carry (plan amendment 199). A plugin
// kept by a manager the policy now forbids, a `deny` of it or a `via` to another, that would run a step refuses the
// whole plan: the forbidden manager never acts, and the item moves only once the owner removes it and applies
// (ADR-022).
async function plannedOne(
    context: Context,
    machine: Machine,
    one: Apped,
    against: Against & { readonly lists: Lists; readonly brought: ReadonlySet<string> },
): Promise<readonly [readonly Act[], Install | undefined, readonly string[]]> {
    const at = against.records.find((record) => record.plugin === one.name);
    if (at === undefined && (await created(context, machine, one))) {
        return [[], undefined, []];
    }
    const { changed, plans } = judged(at, one, {
        machine: machine.name(),
        marks: against.marks ?? false,
        named: against.named,
    });
    if (!plans) {
        return [[], undefined, []];
    }
    const body = await bodyFor(context, machine, one, {
        ...against,
        fetches: against.fetches && fetchable(context, changed),
    });
    const marked = changed === undefined ? {} : { changed };
    const { method, record } = await begun(context, machine, one, at);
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
    return [acts.map((act) => ({ ...act, ...marked })), record, notices];
}

// invariant: the steps of an install of the plugins wanted and of what they require, each after what it requires, and
// the record each begins, read against the records of the machine: a recorded plugin whose source is the
// one it ran plans nothing once its record is settled, and retries while it is begun; one whose plugin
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
        const records: Install[] = [];
        const progress = new Map<string, Progress>();
        const needed: string[] = [];
        const notices: Notice[] = [];
        const brought = new Set<string>();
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
                    { ...given, brought, lists },
                );
                acts.push(...steps);
                if (record !== undefined) {
                    records.push(record);
                    const prior = given.records.find((previous) => previous.plugin === one.name);
                    progress.set(one.name, {
                        required: names(one.method),
                        prior: prior?.added ?? [],
                    });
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
        return { acts, needed, notices, progress, records };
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
    const removing: Install[] = [];
    for (const name of given.names) {
        const record = given.records.find((one) => one.plugin === name);
        if (record === undefined) {
            continue;
        }
        const others = given.records
            .filter((other) => !removing.some((one) => one.plugin === other.plugin))
            .map(recordOf);
        const wanted = removal(recordOf(record), others);
        const taken = wanted.filter(await heldOf(context, machine, record.way, wanted));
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
        removing.push(record);
    }
    return { acts, needed: [], notices: taking.notices, records: removing };
}
