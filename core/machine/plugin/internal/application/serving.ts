import type { Server } from '../../../../plugin/manifest.ts';
import {
    blockOwner,
    blocksServer,
    elsewhere,
    entersServer,
    ownerLine,
    plain,
    replacing,
    sameOwner,
    says,
} from '../domain/agented.ts';
import type { Given, Owner } from '../domain/agented.ts';
import { blockIn, entryOf, ledgerOf, tomlBody, unpaired } from '../domain/agents.ts';
import type { Agent } from '../domain/agents.ts';
import { claimed } from '../domain/claimed.ts';
import type { Home, Seen } from './agentry.ts';

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// value: a JSON file of the home read as an object: an absent or empty file is an empty one, and a file that holds no
// object is none.
export function parsed(seen: Seen | undefined): Readonly<Record<string, unknown>> | undefined {
    if (seen?.kind !== 'file' || seen.text.trim() === '') {
        return {};
    }
    try {
        const value: unknown = JSON.parse(seen.text);
        return isRecord(value) ? value : undefined;
    } catch {
        return undefined;
    }
}

function same(one: unknown, other: unknown): boolean {
    return JSON.stringify(one) === JSON.stringify(other);
}

// value: what a ledger keeps of one entry Spwn wrote: the entry, and the plugin and sum it was written from, none for
// an entry of a ledger that names none.
export function ledgered(
    value: unknown,
): undefined | { readonly entry: unknown; readonly owner?: Owner } {
    if (value === undefined) {
        return undefined;
    }
    if (isRecord(value) && 'entry' in value) {
        const { entry, plugin, sum } = value;
        return typeof plugin === 'string' && typeof sum === 'string'
            ? { entry, owner: { plugin, sum } }
            : { entry };
    }
    return { entry: value };
}

// value: the accounts a server needs that the machine does not have.
function missing(server: Server, accounts: ReadonlySet<string>): readonly string[] {
    return (server.secrets ?? []).map((one) => one.account).filter((one) => !accounts.has(one));
}

function jsonSteps(owner: Owner, agent: Agent, server: Server, home: Home): readonly Given[] {
    const { plugin } = owner;
    const config = parsed(home.at.get(agent.config));
    const ledger = parsed(home.at.get(ledgerOf(agent)));
    if (config === undefined || ledger === undefined) {
        return [
            plain(
                says(
                    plugin,
                    `~/${agent.config} is no JSON object Spwn can read, so the MCP server ${server.name} is not written for ${agent.command}`,
                ),
            ),
        ];
    }
    if (!home.jq) {
        return [
            plain(
                says(
                    plugin,
                    `the machine has no \`jq\`, which writes the MCP server ${server.name} into ~/${agent.config}: a plugin that provides \`jq\` brings it`,
                ),
            ),
        ];
    }
    return entered(owner, agent, server, { config, ledger });
}

// value: whether a ledger keeps the entry as Spwn writes it now, from this plugin at this sum.
function writtenSo(
    kept: ReturnType<typeof ledgered>,
    as: { readonly now: unknown; readonly owner: Owner },
): boolean {
    return same(kept?.entry, as.now) && sameOwner(kept?.owner, as.owner);
}

// invariant: an entry as Spwn writes it now, under a key the ledger says it wrote or under none, plans nothing when
// the file and the ledger both hold it, from this plugin at this sum; one the file holds otherwise than the ledger says
// is the owner's. An entry the ledger says Spwn wrote otherwise, or from another plugin or sum, is a change of what Spwn
// placed, marked so.
function entered(
    owner: Owner,
    agent: Agent,
    server: Server,
    read: {
        readonly config: Readonly<Record<string, unknown>>;
        readonly ledger: Readonly<Record<string, unknown>>;
    },
): readonly Given[] {
    const { plugin } = owner;
    const now = entryOf(agent, server);
    const held = read.config[agent.key];
    const current = isRecord(held) ? held[server.name] : undefined;
    const kept = ledgered(read.ledger[server.name]);
    const before = kept?.entry;
    const ours = writtenSo(kept, { now, owner });
    if (current !== undefined && same(current, now) && ours) {
        return [];
    }
    if (current !== undefined && !same(current, before) && !same(current, now)) {
        return [
            plain(
                says(
                    plugin,
                    `~/${agent.config} holds an MCP server ${server.name} of the owner's: it is left, and Spwn's is not written for ${agent.command}`,
                ),
            ),
        ];
    }
    const step = entersServer(owner, agent, server.name, {
        before: current === undefined ? null : before,
        now,
    });
    return kept === undefined || ours
        ? [plain(step)]
        : [{ changed: JSON.stringify(now), step: replacing(step) }];
}

function tomlSteps(owner: Owner, agent: Agent, server: Server, home: Home): readonly Given[] {
    const { plugin } = owner;
    const seen = home.at.get(agent.config);
    const text = seen?.kind === 'file' ? seen.text : '';
    if (unpaired(text, server.name)) {
        return [
            plain(
                says(
                    plugin,
                    `~/${agent.config} holds Spwn's markers of the MCP server ${server.name} out of their pairs: the file is left as it is, and the server is not written for ${agent.command} until the markers are mended by hand`,
                ),
            ),
        ];
    }
    const claim = claimed(text, server.name);
    if (claim === 'owner') {
        return [
            plain(
                says(
                    plugin,
                    `~/${agent.config} holds an MCP server ${server.name} of the owner's: it is left, and Spwn's is not written for ${agent.command}`,
                ),
            ),
        ];
    }
    if (claim === 'unsure') {
        return [
            plain(
                says(
                    plugin,
                    `~/${agent.config} holds \`mcp_servers\` in a form Spwn does not read for sure, which may hold an MCP server ${server.name} of the owner's: the file is left as it is, and Spwn's is not written for ${agent.command}`,
                ),
            ),
        ];
    }
    const body = `${ownerLine(owner)}\n${tomlBody(server)}`;
    const block = blockIn(text, server.name);
    if (block === body) {
        return [];
    }
    const step = blocksServer(plugin, agent, server.name, body);
    return block === undefined ? [plain(step)] : [{ changed: body, step: replacing(step) }];
}

// value: whether what an agent's configuration holds under the server's name was written by Spwn from another plugin
// of the plan, as its ledger entry or its block says: that plugin's, which this one leaves.
function theirs(
    plugin: string,
    agent: Agent,
    name: string,
    seen: { readonly home: Home; readonly plan: ReadonlySet<string> },
): boolean {
    if (agent.format === 'json') {
        const ledger = parsed(seen.home.at.get(ledgerOf(agent)));
        const owner = ledgered(ledger?.[name])?.owner;
        return elsewhere(owner, plugin, seen.plan);
    }
    const file = seen.home.at.get(agent.config);
    const block = file?.kind === 'file' ? blockIn(file.text, name) : undefined;
    return block !== undefined && elsewhere(blockOwner(block), plugin, seen.plan);
}

// invariant: a server is written into each agent's own configuration, by its key in a JSON file or between Spwn's
// markers in a TOML one, each with the plugin and sum it came from; a server whose secret comes from an account the machine does not have is given to no agent,
// and the plan says so. Its secrets are written as references to the variables that hold them, never as values. What
// another plugin of the plan wrote under its name is that plugin's, and is left.
export function serverSteps(
    owner: Owner,
    server: Server,
    to: {
        readonly agents: readonly Agent[];
        readonly home: Home;
        readonly accounts: ReadonlySet<string>;
        readonly plan?: ReadonlySet<string>;
    },
): readonly Given[] {
    const seen = { home: to.home, plan: to.plan ?? new Set([owner.plugin]) };
    const lacking = missing(server, to.accounts);
    if (lacking.length > 0) {
        return [
            plain(
                says(
                    owner.plugin,
                    `the MCP server ${server.name} is skipped: this machine has no account ${lacking.join(', ')} to give its secret`,
                ),
            ),
        ];
    }
    return to.agents.flatMap((agent) =>
        theirs(owner.plugin, agent, server.name, seen)
            ? []
            : agent.format === 'json'
              ? jsonSteps(owner, agent, server, to.home)
              : tomlSteps(owner, agent, server, to.home),
    );
}
