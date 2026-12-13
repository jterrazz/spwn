import type { Server } from '../../../../plugin/manifest.ts';
import { blocksServer, entersServer, plain, replacing, says } from '../domain/agented.ts';
import type { Given } from '../domain/agented.ts';
import {
    blockIn,
    entryOf,
    ledgerOf,
    ownedElsewhere,
    tomlBody,
    unpaired,
} from '../domain/agents.ts';
import type { Agent } from '../domain/agents.ts';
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

// value: the accounts a server needs that the machine does not have.
function missing(server: Server, accounts: ReadonlySet<string>): readonly string[] {
    return (server.secrets ?? []).map((one) => one.account).filter((one) => !accounts.has(one));
}

function jsonSteps(plugin: string, agent: Agent, server: Server, home: Home): readonly Given[] {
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
    return entered(plugin, agent, server, { config, ledger });
}

// invariant: an entry as Spwn writes it now, under a key the ledger says it wrote or under none, plans nothing when
// the file and the ledger both hold it; one the file holds otherwise than the ledger says is the owner's. An entry the
// ledger says Spwn wrote otherwise is a change of what Spwn placed, marked so.
function entered(
    plugin: string,
    agent: Agent,
    server: Server,
    read: {
        readonly config: Readonly<Record<string, unknown>>;
        readonly ledger: Readonly<Record<string, unknown>>;
    },
): readonly Given[] {
    const now = entryOf(agent, server);
    const held = read.config[agent.key];
    const current = isRecord(held) ? held[server.name] : undefined;
    const before = read.ledger[server.name];
    if (current !== undefined && same(current, now) && same(before, now)) {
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
    const step = entersServer(plugin, agent, server.name, {
        before: current === undefined ? null : before,
        now,
    });
    return before === undefined || same(before, now)
        ? [plain(step)]
        : [{ changed: JSON.stringify(now), step: replacing(step) }];
}

function tomlSteps(plugin: string, agent: Agent, server: Server, home: Home): readonly Given[] {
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
    if (ownedElsewhere(text, server.name)) {
        return [
            plain(
                says(
                    plugin,
                    `~/${agent.config} holds an MCP server ${server.name} of the owner's: it is left, and Spwn's is not written for ${agent.command}`,
                ),
            ),
        ];
    }
    const body = tomlBody(server);
    const block = blockIn(text, server.name);
    if (block === body) {
        return [];
    }
    const step = blocksServer(plugin, agent, server.name, body);
    return block === undefined ? [plain(step)] : [{ changed: body, step: replacing(step) }];
}

// invariant: a server is written into each agent's own configuration, by its key in a JSON file or between Spwn's
// markers in a TOML one; a server whose secret comes from an account the machine does not have is given to no agent,
// and the plan says so. Its secrets are written as references to the variables that hold them, never as values.
export function serverSteps(
    plugin: string,
    server: Server,
    to: {
        readonly agents: readonly Agent[];
        readonly home: Home;
        readonly accounts: ReadonlySet<string>;
    },
): readonly Given[] {
    const lacking = missing(server, to.accounts);
    if (lacking.length > 0) {
        return [
            plain(
                says(
                    plugin,
                    `the MCP server ${server.name} is skipped: this machine has no account ${lacking.join(', ')} to give its secret`,
                ),
            ),
        ];
    }
    return to.agents.flatMap((agent) =>
        agent.format === 'json'
            ? jsonSteps(plugin, agent, server, to.home)
            : tomlSteps(plugin, agent, server, to.home),
    );
}
