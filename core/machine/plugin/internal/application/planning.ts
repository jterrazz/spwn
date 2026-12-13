import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { App, Manifest } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import { scriptTooLarge, stepFailed } from '../../contract/modes.ts';
import { entries, managersOf, way } from '../domain/method.ts';
import type { Method } from '../domain/method.ts';
import { again, begin, removal } from '../domain/record.ts';
import type { Record } from '../domain/record.ts';
import { asked, mostBody, names, removes, removesAsRoot } from '../domain/steps.ts';
import { reading } from './archive.ts';
import type { Lists } from './archive.ts';
import type { Exact, Later } from './exact.ts';
import type { Library } from './gateway/gateway.ts';
import { judged } from './judged.ts';
import { actsOf } from './later.ts';
import { heldOf, read } from './reading.ts';
import type { Handed } from './reading.ts';
import type { Policies } from './resolving.ts';
import { simulated } from './simulated.ts';
import { bodyOf } from './source.ts';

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
};

// value: the steps of a plan, the records it begins or settles, and every plugin read, the ones required included.
export type Planned = {
    readonly acts: readonly Act[];
    readonly records: readonly Install[];
    readonly needed: readonly string[];
};

const encoder = new TextEncoder();

export function recordOf(install: Install): Record {
    return { added: install.added, names: install.names, plugin: install.plugin };
}

// invariant: a script's body is fetched once per act, as the user, into the engine, which hashes those bytes and hands
// the very same bytes to the step that runs them: nothing between the hash and the run is read again, from the address
// or from a file. No file is written, since a machine's run takes words and no input; so a body past the most a
// machine takes in one word refuses the plan here, before anything of it runs. curl reads the address as it is
// written, never as a pattern of several (`--globoff`).
export async function fetched(
    context: Context,
    machine: Machine,
    plugin: string,
    address: string,
): Promise<readonly [body: string, digest: string]> {
    let got: Awaited<ReturnType<Machine['run']>>;
    try {
        got = await machine.run(
            context,
            'curl',
            '-fsSL',
            '--globoff',
            '--proto',
            '=https',
            address,
        );
    } catch (error) {
        throw stepFailed.because(`${plugin}: curl ${address}`, error);
    }
    if (got.exit !== 0) {
        throw stepFailed.of(`${plugin}: curl ${address} (exit ${String(got.exit)})`);
    }
    const size = encoder.encode(got.output).length;
    if (size > mostBody) {
        throw scriptTooLarge.of(
            `${plugin}: ${address} serves ${String(size)} bytes, past the ${String(mostBody)} (128 KiB) a machine takes in one word`,
        );
    }
    return [got.output, bodyOf(got.output)];
}

// value: one plugin of a plan with an app, the digest of what the Library gave of it, and the method chosen for the
// machine.
type Apped = {
    readonly name: string;
    readonly app: App;
    readonly method: Method;
    readonly source: string;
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

// value: the record an install of one plugin begins, from what the machine holds now, over the record it had.
async function begun(
    context: Context,
    machine: Machine,
    one: Apped,
    held: {
        readonly at: Install | undefined;
        readonly digest: string;
        readonly versions: readonly { readonly name: string; readonly version: string }[];
    },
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
    const versions = held.versions.filter((each) => whole.names.includes(each.name));
    return {
        ...base,
        added: whole.added,
        names: whole.names,
        ...(versions.length === 0 ? {} : { versions }),
    };
}

// invariant: one plugin's steps and the record it begins, as `judged` reads its record: none for one whose settled
// record holds the app and body it would run, every step again for one whose record is still begun or that was named
// again, every step marked for one a Machinefile's key plans again since its file changed, and otherwise a refusal of
// the whole plan. Before a step is planned, its manager says it holds exactly one package of each name the method
// asks, and the step names it at that version; a name it does not hold so refuses the whole plan. A manager other than apt that
// an earlier plugin of the same plan installs (`brought`) is not asked yet, since it may not be on the machine: its
// step is named as checked once that manager is installed, and asks it at the carry (plan amendment 199).
async function plannedOne(
    context: Context,
    machine: Machine,
    one: Apped,
    against: Against & { readonly lists: Lists; readonly brought: ReadonlySet<string> },
): Promise<readonly [readonly Act[], Install | undefined]> {
    const at = against.records.find((record) => record.plugin === one.name);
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
    return [
        acts.map((act) => ({ ...act, ...marked })),
        await begun(context, machine, one, {
            at,
            digest,
            versions: acts.flatMap((act) =>
                act.exact === undefined
                    ? []
                    : [{ name: act.exact.name, version: act.exact.version }],
            ),
        }),
    ];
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
    },
): Promise<Planned> {
    return await reading(context, machine, async (lists) => {
        const acts: Act[] = [];
        const records: Install[] = [];
        const needed: string[] = [];
        const brought = new Set<string>();
        for (const one of await read(context, handed, machine, {
            requiring: true,
            wanted: given.wanted,
            policies: given.policies,
        })) {
            needed.push(one.name);
            const { app } = one.manifest;
            if (one.method !== undefined && app !== undefined) {
                const [steps, record] = await plannedOne(
                    context,
                    machine,
                    { app, method: one.method, name: one.name, source: one.source },
                    { ...given, brought, lists },
                );
                acts.push(...steps);
                records.push(...(record === undefined ? [] : [record]));
                for (const each of steps.length > 0 ? managersOf(one.manifest) : []) {
                    brought.add(each);
                }
            }
        }
        return { acts, needed, records };
    });
}

// value: a plugin's manifest as the Library gives it now, none when it holds none or cannot read it.
async function manifestOf(
    context: Context,
    library: Library,
    name: string,
): Promise<Manifest | undefined> {
    try {
        const [manifest] = await library.plugin(context, name);
        return manifest;
    } catch {
        return undefined;
    }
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
    const acts: Act[] = [];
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
