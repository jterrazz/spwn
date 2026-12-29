import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Manifest } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import { isSaid } from '../domain/agented.ts';
import type { Given } from '../domain/agented.ts';
import { agents, agentsOf, unservedOf } from '../domain/agents.ts';
import type { PlanSources } from './access.ts';
import { agentRemovals, agentSteps, homeOf, pathsOf } from './agentry.ts';
import type { Home } from './agentry.ts';
import { defaultKeys, defaultsOf, defaultSteps, defaultTakings } from './defaulting.ts';
import { filePaths, fileRemovals, fileSteps, marksOf, takingPaths } from './filing.ts';
import type { Library } from './gateway/gateway.ts';
import { heldOf } from './holders.ts';
import type { Merges } from './joining.ts';
import { outlived } from './older.ts';
import type { Act, Notice } from './plan.ts';

// value: a plugin's manifest as the Library gives it now, none when it holds none or cannot read it.
export async function manifestOf(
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

// value: what the agents' steps of a plan give it: the acts it carries, and what it says with no step.
type Gave = { readonly acts: readonly Act[]; readonly notices: readonly Notice[] };

// value: a plugin read, by its name and its manifest.
type Read = { readonly name: string; readonly manifest: Manifest };

// value: a plugin of a plan, read, with the sum of what the Library gave of it, and the one of what it does.
type Summed = Read & { readonly runs: string; readonly source: string };

export function carries(manifest: Pick<Manifest, 'servers' | 'skills'>): boolean {
    return (manifest.skills ?? []).length + (manifest.servers ?? []).length > 0;
}

function files(manifest: Pick<Manifest, 'defaults' | 'files'>): boolean {
    return (manifest.files ?? []).length + (manifest.defaults ?? []).length > 0;
}

// value: the commands the plugins given provide, with those of every plugin a record of the machine holds.
async function providedOf(
    context: Context,
    library: Library,
    manifests: readonly Manifest[],
    records: readonly Install[],
): Promise<ReadonlySet<string>> {
    const provided = new Set(manifests.flatMap((one) => one.provides ?? []));
    for (const record of records) {
        const manifest = await manifestOf(context, library, record.plugin);
        for (const command of manifest?.provides ?? []) {
            provided.add(command);
        }
    }
    return provided;
}

// value: what a plugin's steps give a plan: a line that only says is a notice of the plugin, which no carry runs and
// no plan counts as a step; every other step is an act, and one that writes again what Spwn placed before is marked
// with what it writes now, which runs only on the word given to the day's apply (`consented`); one whose last word is
// the text of a file it places keeps saying so (`data`).
export function acted(plugin: string, steps: readonly Given[]): Gave {
    return {
        acts: steps
            .filter(({ step }) => !isSaid(step))
            .map(({ changed, data, daytime, step }) => ({
                fetched: false,
                plugin,
                step,
                ...(changed === undefined ? {} : { changed }),
                ...(data === undefined ? {} : { data }),
                ...(daytime === undefined ? {} : { daytime }),
            })),
        notices: steps
            .filter(({ step }) => isSaid(step))
            .map(({ step }) => ({ plugin, says: step.does() })),
    };
}

// value: the sum of what a plugin does, or the one of its every byte while the home holds an item an engine marked so,
// but an older copy of a skill whose new one stands, which stays marked so for ever.
function sumFor({ runs, source }: Summed, home: Home): string {
    const silent = outlived(home.at);
    const marked = [...home.at].some(
        ([path, { text }]) => !silent.has(path) && text.includes(source),
    );
    return marked ? source : runs;
}

// invariant: the files of the plugins of a plan are placed by the same read of the home and before the agents' items,
// whenever a plugin of the plan gives a file (`filing.ts`); a plugin taken back takes its files and blocks back by the
// marks the machine holds.
//
// invariant: the skills and MCP servers of the plugins of a plan go to the agents of the machine, found by the
// commands the plan's plugins and the recorded ones provide, after every app of the plan, so an agent, `jq` and `git`
// the same plan installs are there before them; the home is read once for them all, whenever the machine has an agent
// Spwn serves, so a plugin still in the file whose file dropped every skill and server takes back what Spwn placed of
// it. Each item is written with its plugin's sum, which is the record a plugin of skills and servers alone keeps: an
// item that says another sum is a change of its file. A skill or a server two plugins of the plan give is held by the
// first of them in the file's whole union in its carry order (`heldOf` over `whole`), which writes over an item that
// names any other plugin, a change of what Spwn placed.
export async function agentActs(
    context: Context,
    handed: PlanSources,
    machine: Machine,
    given: {
        readonly read: readonly Summed[];
        readonly whole: readonly Read[];
        readonly records: readonly Install[];
        readonly accounts: readonly string[];
    },
): Promise<Gave> {
    if (given.read.length === 0) {
        return { acts: [], notices: [] };
    }
    const manifests = given.read.map((one) => one.manifest);
    const provided = await providedOf(context, handed.library, manifests, given.records);
    const found = agentsOf(provided);
    const filed = given.read.some((one) => files(one.manifest));
    const home = await homeOf(context, machine, [
        ...pathsOf(manifests, found),
        ...(filed ? filePaths(given.read) : []),
    ]);
    const marked = filed ? marksOf(home) : [];
    const defaults = await defaultsOf(context, machine, defaultKeys(given.read, marked));
    const accounts = new Set(given.accounts);
    const held = heldOf(given.whole);
    const seen = {
        ...home,
        git: home.git || provided.has('git'),
        jq: home.jq || provided.has('jq'),
    };
    const merges: Merges = new Map();
    const gave = given.read.map((one) => {
        const owner = { plugin: one.name, sum: sumFor(one, home) };
        return acted(one.name, [
            ...(filed ? fileSteps(owner, one.manifest, home, merges) : []),
            ...(filed ? defaultSteps(owner, one.manifest, defaults, marked) : []),
            ...agentSteps(owner, one.manifest, {
                accounts,
                agents: found,
                held,
                home: seen,
                unserved: unservedOf(provided),
            }),
        ]);
    });
    return {
        acts: gave.flatMap((one) => one.acts),
        notices: gave.flatMap((one) => one.notices),
    };
}

// value: what a taking back of one plugin does on a home read, by what the home alone says Spwn placed of it.
export function takenFrom(
    home: Home,
    { manifest, name }: { readonly name: string; readonly manifest: Pick<Manifest, 'skills'> },
): Gave {
    return acted(name, [
        ...[
            ...agentRemovals(name, { agents, home, skills: manifest.skills }),
            ...fileRemovals(name, home),
        ].map((step) => ({ step })),
        ...defaultTakings(name, marksOf(home)),
    ]);
}

// invariant: the skills and MCP servers of the plugins taken back are taken back from every agent of the machine
// before any app is, and only what Spwn placed: an item's mark, ledger entry or block on the machine, which names the
// plugin it came from, is what says Spwn placed it, read for every agent Spwn knows, whether its plugin is still there
// or not. The home is read for every plugin handed back, so one the Library no longer gives, or whose file dropped
// every skill and server, is taken back by what the machine says, with no manifest.
export async function agentTakings(
    context: Context,
    handed: PlanSources,
    machine: Machine,
    given: { readonly names: readonly string[] },
): Promise<Gave> {
    if (given.names.length === 0) {
        return { acts: [], notices: [] };
    }
    const read: {
        readonly name: string;
        readonly manifest: Pick<Manifest, 'servers' | 'skills'>;
    }[] = [];
    for (const name of given.names) {
        const manifest = await manifestOf(context, handed.library, name);
        read.push({ manifest: manifest !== undefined && carries(manifest) ? manifest : {}, name });
    }
    const home = await homeOf(context, machine, [
        ...pathsOf(
            read.map((one) => one.manifest),
            agents,
        ),
        ...takingPaths(),
    ]);
    const taken = read.map((one) => takenFrom(home, one));
    return {
        acts: taken.flatMap((one) => one.acts),
        notices: taken.flatMap((one) => one.notices),
    };
}
