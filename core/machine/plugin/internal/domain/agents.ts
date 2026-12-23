import type { Server } from '../../../../plugin/manifest.ts';

// value: how an agent's configuration holds its MCP servers: a JSON file whose one key maps each server by its name,
// or a TOML file whose tables `[mcp_servers.<name>]` each hold one.
export type Format = 'json' | 'toml';

// value: one agent a machine may run, found by the command a plugin provides for it: the folder of the home its skills
// are read from, those an older Spwn placed them in (`former`), the file of the home its MCP servers are read from, and
// how that file holds them.
export type Agent = {
    readonly command: string;
    readonly skills: string;
    readonly former: readonly string[];
    readonly config: string;
    readonly format: Format;
    readonly key: string;
    readonly ledger: string;
};

// value: the agents Spwn gives skills and MCP servers to, each where it reads them for its user (2026-12-13): Claude
// Code, Codex and Gemini CLI. OpenCode reads its own under `~/.config`, a root no code names (K-05), so it waits for
// the agent's plugin to say where it reads them. Codex documents `~/.agents/skills` alone, and reads `~/.codex/skills`
// as a deprecated place (0.179.0); Gemini CLI reads `~/.agents/skills` over `~/.gemini/skills`, and warns at each start
// of a skill it finds in both (0.74.1), so the two share one copy (2026-12-22). An
// agent is on a machine when a plugin there provides its command. Codex's servers are blocks of its TOML, which say themselves whose they are, so it keeps no ledger.
export const agents: readonly Agent[] = [
    {
        command: 'claude',
        config: '.claude.json',
        former: [],
        format: 'json',
        key: 'mcpServers',
        ledger: '.claude/spwn-mcp.json',
        skills: '.claude/skills',
    },
    {
        command: 'codex',
        config: '.codex/config.toml',
        former: ['.codex/skills'],
        format: 'toml',
        key: 'mcp_servers',
        ledger: '',
        skills: '.agents/skills',
    },
    {
        command: 'gemini',
        config: '.gemini/settings.json',
        former: ['.gemini/skills'],
        format: 'json',
        key: 'mcpServers',
        ledger: '.gemini/spwn-mcp.json',
        skills: '.agents/skills',
    },
];

// value: the agents Spwn knows and does not serve yet, by their commands: OpenCode, until its plugin says where it reads
// its skills and MCP servers.
export const unserved: readonly string[] = ['opencode'];

// value: every folder of skills of the agents Spwn serves, now or before.
export const agentFolders: readonly string[] = [
    ...new Set(agents.flatMap((agent) => [agent.skills, ...agent.former])),
];

// value: every folder of the home Spwn looks at for a link to a skill, as patterns of the shell: those of the agents it
// serves, and the one of any program that keeps its own under `~/.config`, as OpenCode does.
export const skillFolders: readonly string[] = [...agentFolders, '.config/*/skills'];

// value: the agents of a machine Spwn does not serve yet, by the commands its plugins provide.
export function unservedOf(provided: ReadonlySet<string>): readonly string[] {
    return unserved.filter((command) => provided.has(command));
}

// value: the ledger of Spwn's entries beside an agent's JSON configuration.
export function ledgerOf(agent: Agent): string {
    return agent.ledger;
}

// value: the agents of a machine, by the commands its plugins provide, in the order of the table.
export function agentsOf(provided: ReadonlySet<string>): readonly Agent[] {
    return agents.filter((agent) => provided.has(agent.command));
}

// value: an agent, and the commands of the agents its folder of skills is placed for: its own and those that read the
// same folder; none when an agent before it has that folder, so what they share is placed and taken back once.
export type Reader = Agent & { readonly readers: readonly string[] };

export function readersOf(found: readonly Agent[]): readonly Reader[] {
    return found.map((agent, at) => {
        const sharing = found.filter((one) => one.skills === agent.skills);
        const first = found.findIndex((one) => one.skills === agent.skills) === at;
        return { ...agent, readers: first ? sharing.map((one) => one.command) : [] };
    });
}

// value: how the server is started: the program and its words, none for a remote one.
function started(server: Server): readonly [string, readonly string[]] | undefined {
    if (server.npm !== undefined) {
        return ['npx', ['-y', server.npm, ...(server.args ?? [])]];
    }
    if (server.uvx !== undefined) {
        return ['uvx', [server.uvx, ...(server.args ?? [])]];
    }
    return undefined;
}

// value: each secret as a reference to its variable, never a value.
function referenced(server: Server, as: (env: string) => string): Record<string, string> {
    return Object.fromEntries((server.secrets ?? []).map((one) => [one.env, as(one.env)]));
}

function bearer(server: Server, as: (env: string) => string): Record<string, unknown> {
    const [first] = server.secrets ?? [];
    return first === undefined ? {} : { headers: { Authorization: `Bearer ${as(first.env)}` } };
}

// value: how Claude Code reads a variable of its environment in its configuration.
function claudeVariable(env: string): string {
    return `\${${env}}`;
}

// value: how Gemini CLI reads a variable of its environment in its configuration.
function geminiVariable(env: string): string {
    return `$${env}`;
}

function claudeEntry(server: Server): unknown {
    const start = started(server);
    if (start === undefined) {
        return { type: 'http', url: server.url, ...bearer(server, claudeVariable) };
    }
    const env = referenced(server, claudeVariable);
    return {
        args: start[1],
        command: start[0],
        type: 'stdio',
        ...(Object.keys(env).length === 0 ? {} : { env }),
    };
}

function geminiEntry(server: Server): unknown {
    const start = started(server);
    if (start === undefined) {
        return { httpUrl: server.url, ...bearer(server, geminiVariable) };
    }
    const env = referenced(server, geminiVariable);
    return {
        args: start[1],
        command: start[0],
        ...(Object.keys(env).length === 0 ? {} : { env }),
    };
}

// invariant: a TOML string is written as JSON writes it, which TOML's basic strings read the same.
function tomlText(text: string): string {
    return JSON.stringify(text);
}

function tomlList(texts: readonly string[]): string {
    return `[${texts.map(tomlText).join(', ')}]`;
}

// value: the lines of Codex's table for the server: its secrets passed by the names of their variables alone.
export function tomlBody(server: Server): string {
    const envs = (server.secrets ?? []).map((one) => one.env);
    const start = started(server);
    const lines = [`[mcp_servers.${server.name}]`];
    if (start === undefined) {
        lines.push(`url = ${tomlText(server.url ?? '')}`);
        const [first] = envs;
        if (first !== undefined) {
            lines.push(`bearer_token_env_var = ${tomlText(first)}`);
        }
    } else {
        lines.push(`command = ${tomlText(start[0])}`, `args = ${tomlList(start[1])}`);
        if (envs.length > 0) {
            lines.push(`env_vars = ${tomlList(envs)}`);
        }
    }
    return lines.join('\n');
}

// value: the entry an agent's JSON configuration holds for the server, as that agent reads one.
export function entryOf(agent: Agent, server: Server): unknown {
    switch (agent.command) {
        case 'gemini': {
            return geminiEntry(server);
        }
        default: {
            return claudeEntry(server);
        }
    }
}

// value: the markers of a server's block in a TOML file (ADR-024).
export function markersOf(name: string): readonly [start: string, end: string] {
    return [`# >>> spwn mcp ${name} >>>`, `# <<< spwn mcp ${name} <<<`];
}

// value: the name of every server a TOML text holds a start marker of Spwn's for, once each.
export function blockNames(text: string): readonly string[] {
    const names = text
        .split('\n')
        .map((line) => /^# >>> spwn mcp (?<name>\S+) >>>$/u.exec(line)?.groups?.name)
        .filter((name) => name !== undefined);
    return [...new Set(names)];
}

// value: the lines between the markers of the server's block in a TOML text; none when the text holds no such block.
export function blockIn(text: string, name: string): string | undefined {
    const [start, end] = markersOf(name);
    const lines = text.split('\n');
    const from = lines.indexOf(start);
    const to = lines.indexOf(end);
    return from === -1 || to <= from ? undefined : lines.slice(from + 1, to).join('\n');
}

// value: whether a TOML text holds the markers of the server's block other than in pairs, each start followed by its end
// before any other marker of that name: a block edited by hand or moved, which no step cuts.
export function unpaired(text: string, name: string): boolean {
    const [start, end] = markersOf(name);
    let inside = false;
    for (const line of text.split('\n')) {
        if (line === start) {
            if (inside) {
                return true;
            }
            inside = true;
        } else if (line === end) {
            if (!inside) {
                return true;
            }
            inside = false;
        }
    }
    return inside;
}
