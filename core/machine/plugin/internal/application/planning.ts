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
import { agentActs, agentTakings, carries, manifestOf } from './giving.ts';
import { created, forbids, heldOf } from './held.ts';
import { judged } from './judged.ts';
import { actsOf } from './later.ts';
import { read } from './reading.ts';
import type { Chosen, Handed } from './reading.ts';
import type { Policies } from './resolving.ts';
import { simulated } from './simulated.ts';

// value: one step of a plan, with the plugin it is for, whether its last word is the body of a script fetched from its
// address, which is data the guard does not read as words, and, for a step that asks a manager for a name, that name
// and the version the plan named it at; the step that refreshes a manager's lists says so, and a step of a plugin a
// Machinefile's key plans again since its file changed carries the plugin's sum now (`changed`).
export type Act = {
    readonly plugin: string;
    readonly step: Step;
    readonly fetched: boolean;
    readonly exact?: Exact;
    readonly later?: Later;
    readonly refreshes?: true;
    readonly changed?: string;
    readonly said?: true;
};

// value: the steps of a plan, the records it begins or settles, and every plugin read, the ones required included.
export type Planned = {
    readonly acts: readonly Act[];
    readonly records: readonly Install[];
    readonly needed: readonly string[];
};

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

// value: the body a script fetched from its address, and its digest; none for every other way. A plan that fetches
// nothing reads the body as the one its record ran, so it shows what an install whose script is served unchanged
// carries, and an install whose body changed since is a plan its digest no longer names.
async function bodyFor(
    context: Context,
    machine: Machine,
    one: Apped,
    against: Against & { readonly at: Install | undefined },
): Promise<readonly [body: string, digest: string]> {
    const { script } = one.method;
    if (way(one.method) !== 'script' || (script?.run ?? '') !== '') {
        return ['', ''];
    }
    return against.fetches
        ? await fetched(context, machine, one.name, script?.url ?? '')
        : ['', against.at?.body ?? ''];
}

// value: the record an install of one plugin begins, from what the machine holds now, over the record it had, whose
// versions it keeps until the settle reads them again once the steps ran.
async function begun(
    context: Context,
    machine: Machine,
    one: Apped,
    held: { readonly at: Install | undefined; readonly digest: string },
): Promise<Install | undefined> {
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
        const body = held.digest === '' ? {} : { body: held.digest };
        return { ...base, added: [], names: [asked(script)], ...body };
    }
    const asking = names(one.method);
    if (asking.length === 0) {
        return undefined;
    }
    const record = begin(one.name, asking, await heldOf(context, machine, by, asking));
    const whole = held.at === undefined ? record : again(recordOf(held.at), record);
    const versions = (held.at?.versions ?? []).filter((each) => whole.names.includes(each.name));
    return {
        ...base,
        added: whole.added,
        names: whole.names,
        ...(versions.length === 0 ? {} : { versions }),
    };
}

// invariant: one plugin's steps and the record it begins, as `judged` reads its record: none for a script no record
// holds whose path it creates is on the machine (`created`), none for one whose settled record holds the app and body
// it would run, every step again for one whose record is still begun or that was named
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
): Promise<readonly [readonly Act[], Install | undefined]> {
    const at = against.records.find((record) => record.plugin === one.name);
    if (at === undefined && (await created(context, machine, one))) {
        return [[], undefined];
    }
    const [body, digest] = await bodyFor(context, machine, one, { ...against, at });
    const { changed, plans } = judged(at, one, {
        digest,
        machine: machine.name(),
        marks: against.marks ?? false,
        named: against.named,
    });
    if (!plans) {
        return [[], undefined];
    }
    const marked = changed === undefined ? {} : { changed };
    const acts = await actsOf(context, machine, one, { ...against, body, ...marked });
    forbids(one, acts.length > 0);
    return [
        acts.map((act) => ({ ...act, ...marked })),
        await begun(context, machine, one, { at, digest }),
    ];
}

// value: what the other key of the file plans beside this one: the plugins it lists before this key's plugins, and
// those it lists after them.
export type Beside = () => Promise<{
    readonly before: readonly string[];
    readonly after: readonly string[];
}>;

// invariant: a skill or an MCP server is held over the file's whole union in its carry order, the plugins under
// `plugins:` and what they require first, then the plugins of the packs, each once, so both keys of the file decide
// the same holder and see the same plugins of the plan; the other key's plugins are read only when a plugin of this
// plan gives a skill or a server, and a plan of no file is its own union.
async function wholeOf(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: {
        readonly chosen: readonly Chosen[];
        readonly beside?: Beside | undefined;
        readonly policies?: Policies | undefined;
    },
): Promise<readonly Chosen[]> {
    const { chosen } = given;
    if (given.beside === undefined || !chosen.some((one) => carries(one.manifest))) {
        return chosen;
    }
    const { after, before } = await given.beside();
    const of = async (wanted: readonly string[]): Promise<readonly Chosen[]> =>
        wanted.length === 0
            ? []
            : await read(context, handed, machine, {
                  policies: given.policies,
                  requiring: true,
                  wanted,
              });
    const all = [...(await of(before)), ...chosen, ...(await of(after))];
    return all.filter((one, at) => all.findIndex((other) => other.name === one.name) === at);
}

// invariant: the steps of an install of the plugins wanted and of what they require, each after what it requires, and
// the record each begins, read against the records of the machine: a recorded plugin whose source or fetched body is the
// one it ran plans nothing once its record is settled, and every step again while it is begun; one whose plugin or
// body changed since refuses the whole plan unless named holds it, or, its file changed, the key marks it (`judged`).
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
        const needed: string[] = [];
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
                const [steps, record] = await plannedOne(
                    context,
                    machine,
                    { ...one, app, method: one.method },
                    { ...given, brought, lists },
                );
                acts.push(...steps);
                records.push(...(record === undefined ? [] : [record]));
                for (const each of steps.length > 0 ? managersOf(one.manifest) : []) {
                    brought.add(each);
                }
            }
        }
        acts.push(
            ...(await agentActs(context, handed, machine, {
                accounts: given.policies?.accounts ?? [],
                read: chosen,
                records: given.records,
                whole: await wholeOf(context, handed, machine, { ...given, chosen }),
            })),
        );
        return { acts, needed, records };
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
    const acts: Act[] = [...(await agentTakings(context, handed, machine, given))];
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
    return { acts, needed: [], records: removing };
}
