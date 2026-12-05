import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { App, Manifest, Method } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import { scriptTooLarge, sourceChanged, stepFailed, widens } from '../../contract/modes.ts';
import { way } from '../domain/method.ts';
import { again, begin, removal } from '../domain/record.ts';
import type { Record } from '../domain/record.ts';
import {
    asked,
    installs as installing,
    managed,
    mostBody,
    names,
    removes,
    removesAsRoot,
    simulation,
    widened,
} from '../domain/steps.ts';
import { reading } from './archive.ts';
import type { Lists } from './archive.ts';
import { acted, exactly } from './exact.ts';
import type { Exact } from './exact.ts';
import type { Library } from './gateway/gateway.ts';
import { heldOf, read } from './reading.ts';
import type { Handed } from './reading.ts';
import { bodyOf } from './source.ts';

// value: one step of a plan, with the plugin it is for, whether its last word is the body of a script fetched from its
// address, which is data the guard does not read as words, and, for a step that asks a manager for a name, that name
// and the version the plan named it at; the step that refreshes a manager's lists says so.
export type Act = {
    readonly plugin: string;
    readonly step: Step;
    readonly fetched: boolean;
    readonly exact?: Exact;
    readonly refreshes?: true;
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

// value: the records a plan is read against, the plugins named again, and whether it fetches the scripts it runs:
// an install does, a plan shown before it never does (plan amendment 150 (c)).
type Against = {
    readonly records: readonly Install[];
    readonly named: readonly string[];
    readonly fetches: boolean;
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
    return { ...base, added: whole.added, names: whole.names };
}

// invariant: one plugin's steps and the record it begins: none for one whose settled record holds the app and body it
// would run, every step again for one whose record is still begun, and a refusal of the whole plan for one whose
// plugin (a byte of its file, or of a file it takes from the store) or body changed since, unless it was named
// again. Before a step is planned, its manager says it holds exactly one package of each name the method asks, and
// the step names it at that version; a name it does not hold so refuses the whole plan.
async function plannedOne(
    context: Context,
    machine: Machine,
    one: Apped,
    against: Against & { readonly lists: Lists },
): Promise<readonly [readonly Act[], Install | undefined]> {
    const at = against.records.find((record) => record.plugin === one.name);
    const [body, digest] = await bodyFor(context, machine, one, { ...against, at });
    const same = at?.source === one.source && (at.body ?? '') === digest;
    if (same && at?.begun !== true) {
        return [[], undefined];
    }
    if (at !== undefined && !same && !against.named.includes(one.name)) {
        throw sourceChanged.of(one.name);
    }
    if (at !== undefined && at.way !== way(one.method)) {
        throw sourceChanged.of(`${one.name}: it now installs by ${way(one.method)}`);
    }
    const by = way(one.method);
    const asking = managed(one.method);
    const held = await exactly(
        context,
        machine,
        { lists: against.lists, plugin: one.name, way: by },
        asking,
    );
    const confirmed = { body, held, source: one.source };
    const acts = acted(one.name, installing(one.name, one.app, one.method, confirmed), {
        fetched: body !== '',
        held,
        names: asking,
        way: by,
    });
    return [acts, await begun(context, machine, one, { at, digest })];
}

// invariant: the steps of an install of the plugins wanted and of what they require, each after what it requires, and
// the record each begins, read against the records of the machine: a recorded plugin whose source or fetched body is the
// one it ran plans nothing once its record is settled, and every step again while it is begun; one whose plugin or
// body changed since refuses the whole plan unless named holds it. The names answered last are every plugin read, the
// ones required included. apt is asked from its archive as it stands now, read for this plan alone (`reading`).
export async function installs(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: Against & { readonly wanted: readonly string[] },
): Promise<Planned> {
    return await reading(context, machine, async (lists) => {
        const acts: Act[] = [];
        const records: Install[] = [];
        const needed: string[] = [];
        for (const one of await read(context, handed, machine, {
            requiring: true,
            wanted: given.wanted,
        })) {
            needed.push(one.name);
            const { app } = one.manifest;
            if (one.method !== undefined && app !== undefined) {
                const [steps, record] = await plannedOne(
                    context,
                    machine,
                    { app, method: one.method, name: one.name, source: one.source },
                    { ...given, lists },
                );
                acts.push(...steps);
                records.push(...(record === undefined ? [] : [record]));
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

// invariant: a removal never widens: what the manager's simulation would take besides the names refuses it first.
async function simulated(
    context: Context,
    machine: Machine,
    record: Install,
    taken: readonly string[],
): Promise<void> {
    const simulating = simulation(record.way, taken);
    if (simulating.length === 0) {
        return;
    }
    const ran = await machine.run(context, ...simulating).catch(() => undefined);
    if (ran?.exit !== 0) {
        throw stepFailed.of(
            `${record.plugin}: ${simulating.join(' ')} (exit ${String(ran?.exit ?? 0)})`,
        );
    }
    const wider = widened(ran.output, taken);
    if (wider.length > 0) {
        throw widens.of(`${record.plugin}: ${wider.join(', ')}`);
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
        const asRoot = app !== undefined && removesAsRoot(app, record.way, record.names);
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
