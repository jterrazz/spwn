import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Manifest } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import { isSaid } from '../domain/agented.ts';
import type { Given } from '../domain/agented.ts';
import { agents, agentsOf, unservedOf } from '../domain/agents.ts';
import { agentRemovals, agentSteps, homeOf, pathsOf } from './agentry.ts';
import type { Library } from './gateway/gateway.ts';
import { heldOf } from './holders.ts';
import type { Act } from './planning.ts';
import type { Handed } from './reading.ts';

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

// value: a plugin read, by its name and its manifest.
type Read = { readonly name: string; readonly manifest: Manifest };

// value: a plugin of a plan, read, with the sum of what the Library gave of it.
type Summed = Read & { readonly source: string };

export function carries(manifest: Pick<Manifest, 'servers' | 'skills'>): boolean {
    return (manifest.skills ?? []).length + (manifest.servers ?? []).length > 0;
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

// value: the acts of a plugin's steps: a line that only says marked so, which no carry runs and no plan counts as a
// step, and one that writes again otherwise what Spwn placed before marked with what it writes now, which runs only on
// the word given to the day's apply (`consented`).
function acted(plugin: string, steps: readonly Given[]): readonly Act[] {
    return steps.map(({ changed, step }) => ({
        fetched: false,
        plugin,
        step,
        ...(isSaid(step) ? { said: true as const } : {}),
        ...(changed === undefined ? {} : { changed }),
    }));
}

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
    handed: Handed,
    machine: Machine,
    given: {
        readonly read: readonly Summed[];
        readonly whole: readonly Read[];
        readonly records: readonly Install[];
        readonly accounts: readonly string[];
    },
): Promise<readonly Act[]> {
    if (given.read.length === 0) {
        return [];
    }
    const manifests = given.read.map((one) => one.manifest);
    const provided = await providedOf(context, handed.library, manifests, given.records);
    const found = agentsOf(provided);
    const home = await homeOf(
        context,
        machine,
        pathsOf(
            given.read.map((one) => one.manifest),
            found,
        ),
    );
    const accounts = new Set(given.accounts);
    const held = heldOf(given.whole);
    const seen = {
        ...home,
        git: home.git || provided.has('git'),
        jq: home.jq || provided.has('jq'),
    };
    return given.read.flatMap((one) =>
        acted(
            one.name,
            agentSteps({ plugin: one.name, sum: one.source }, one.manifest, {
                accounts,
                agents: found,
                held,
                home: seen,
                unserved: unservedOf(provided),
            }),
        ),
    );
}

// invariant: the skills and MCP servers of the plugins taken back are taken back from every agent of the machine
// before any app is, and only what Spwn placed: an item's mark, ledger entry or block on the machine, which names the
// plugin it came from, is what says Spwn placed it, read for every agent Spwn knows, whether its plugin is still there
// or not. The home is read for every plugin handed back, so one the Library no longer gives, or whose file dropped
// every skill and server, is taken back by what the machine says, with no manifest.
export async function agentTakings(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: { readonly names: readonly string[] },
): Promise<readonly Act[]> {
    if (given.names.length === 0) {
        return [];
    }
    const read: {
        readonly name: string;
        readonly manifest: Pick<Manifest, 'servers' | 'skills'>;
    }[] = [];
    for (const name of given.names) {
        const manifest = await manifestOf(context, handed.library, name);
        read.push({ manifest: manifest !== undefined && carries(manifest) ? manifest : {}, name });
    }
    const home = await homeOf(
        context,
        machine,
        pathsOf(
            read.map((one) => one.manifest),
            agents,
        ),
    );
    return read.flatMap((one) =>
        acted(
            one.name,
            agentRemovals(one.name, { agents, home }).map((step) => ({ step })),
        ),
    );
}
