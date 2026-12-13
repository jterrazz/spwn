import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Manifest } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import { isSaid } from '../domain/agented.ts';
import type { Given } from '../domain/agented.ts';
import { agents, agentsOf, unservedOf } from '../domain/agents.ts';
import { agentRemovals, agentSteps, homeOf, pathsOf } from './agentry.ts';
import type { Library } from './gateway/gateway.ts';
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

function carries(manifest: Manifest): boolean {
    return (manifest.skills ?? []).length + (manifest.mcp ?? []).length > 0;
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
// commands the plan's plugins and the recorded ones provide, after every app of the plan, so an agent and `jq` the same
// plan installs are there before them; the home is read once for them all.
export async function agentActs(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: {
        readonly read: readonly Read[];
        readonly records: readonly Install[];
        readonly accounts: readonly string[];
    },
): Promise<readonly Act[]> {
    const carrying = given.read.filter((one) => carries(one.manifest));
    if (carrying.length === 0) {
        return [];
    }
    const manifests = given.read.map((one) => one.manifest);
    const provided = await providedOf(context, handed.library, manifests, given.records);
    const found = agentsOf(provided);
    const home = await homeOf(
        context,
        machine,
        pathsOf(
            carrying.map((one) => one.manifest),
            found,
        ),
    );
    const accounts = new Set(given.accounts);
    const seen = { ...home, jq: home.jq || provided.has('jq') };
    return carrying.flatMap((one) =>
        acted(
            one.name,
            agentSteps(one.name, one.manifest, {
                accounts,
                agents: found,
                home: seen,
                unserved: unservedOf(provided),
            }),
        ),
    );
}

// invariant: the skills and MCP servers of the plugins taken back are taken back from every agent of the machine
// before any app is, and only what Spwn placed: a plugin of skills alone keeps no record, so its mark, its ledger and
// its block on the machine are what say Spwn placed them, read for every agent Spwn knows, whether its plugin is still
// there or not.
export async function agentTakings(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: { readonly names: readonly string[] },
): Promise<readonly Act[]> {
    const read: Read[] = [];
    for (const name of given.names) {
        const manifest = await manifestOf(context, handed.library, name);
        if (manifest !== undefined && carries(manifest)) {
            read.push({ manifest, name });
        }
    }
    if (read.length === 0) {
        return [];
    }
    const manifests = read.map((one) => one.manifest);
    const home = await homeOf(context, machine, pathsOf(manifests, agents));
    return read.flatMap((one) =>
        acted(
            one.name,
            agentRemovals(one.name, one.manifest, { agents, home }).map((step) => ({ step })),
        ),
    );
}
