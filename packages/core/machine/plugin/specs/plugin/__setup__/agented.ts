import { createHash } from 'node:crypto';

import { withDocuments } from '../../../../../extension/filed.ts';
import type { Prepared } from '../../../../../extension/key.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { document } from '../../../../../plugin/manifest.ts';
import { runs, source } from '../../../internal/application/source.ts';
import { inWorld } from './store.ts';

const encoder = new TextEncoder();

export const context = background();

export const commit = '0123456789abcdef0123456789abcdef01234567';
export const later = 'fedcba9876543210fedcba9876543210fedcba98';

// value: an agent of the world, by the command it provides, already on the machine.
export function agent(command: string): string {
    return `kind: plugin\nsummary: 'An agent.'\nprovides: [${command}]\napp:\n    installed-if: { command: '${command}' }\n`;
}

// value: a plugin of one skill, taken from a repository at the commit given.
export function skilled(at: string): string {
    return `kind: plugin\nsummary: 'Lore.'\nskills:\n${skill('lore', at)}`;
}

// value: one skill of a list of skills, taken from `someone/<name>` at the commit given.
export function skill(name: string, at: string): string {
    return `    - name: ${name}\n      summary: 'Lore.'\n      repo: someone/${name}\n      path: skills/${name}\n      ref: ${at}\n`;
}

// value: the `mcpServers` files the plugins of the proofs keep, by the path their file names each by.
export const mcpFiles = new Map<string, string>();

// value: the key `mcp` of a plugin, its servers kept in a `mcpServers` file named by what it holds, with the account
// each variable is given by.
export function mcp(
    servers: Readonly<Record<string, unknown>>,
    accounts: Readonly<Record<string, string>> = {},
): string {
    const text = `${JSON.stringify({ mcpServers: servers }, undefined, 4)}\n`;
    const from = `mcp-${createHash('sha256').update(text).digest('hex').slice(0, 12)}.json`;
    mcpFiles.set(from, text);
    const given = Object.entries(accounts).map(([key, value]) => `        ${key}: ${value}\n`);
    return `mcp:\n    from: ${from}\n${given.length > 0 ? `    accounts:\n${given.join('')}` : ''}`;
}

// value: a server of a `mcpServers` file started by npx, at the package given, with the variables given.
export function npx(
    pkg: string,
    variables: readonly string[] = [],
): Readonly<Record<string, unknown>> {
    return {
        args: ['-y', pkg],
        command: 'npx',
        ...(variables.length > 0
            ? { env: Object.fromEntries(variables.map((one) => [one, `\${${one}}`])) }
            : {}),
    };
}

// value: a plugin of one MCP server started by npx, with a secret from the account `github` when asked.
export function served(secret: boolean): string {
    return `kind: plugin\nsummary: 'Lore.'\n${mcp(
        { lore: npx('lore-mcp@1.2.3', secret ? ['GITHUB_TOKEN'] : []) },
        secret ? { GITHUB_TOKEN: 'github' } : {},
    )}`;
}

// value: a plugin of one remote MCP server, signed in by the account `github`.
export const remote = `kind: plugin\nsummary: 'Remote.'\n${mcp(
    {
        hub: {
            headers: { Authorization: `Bearer \${HUB_TOKEN}` },
            type: 'http',
            url: 'https://hub.example/mcp/',
        },
    },
    { HUB_TOKEN: 'github' },
)}`;

export const claudeEntry = { args: ['-y', 'lore-mcp@1.2.3'], command: 'npx', type: 'stdio' };

// value: a machine of the world beside the store, the plugins its Library gives and the packs it reads, which a proof
// may write again.
export type Dev = ReturnType<typeof inWorld> & {
    readonly library: Map<string, string>;
    readonly packs: Map<string, string>;
};

// value: an Ubuntu with `jq`, `git` and the agents given, and the plugin `@fleet/lore` as given.
export function dev(lore: string, agents: readonly string[] = ['claude', 'codex']): Dev {
    const library = new Map<string, string>([['@fleet/lore', lore]]);
    for (const one of agents) {
        library.set(`@fleet/${one}`, agent(one));
    }
    const packs = new Map<string, string>();
    const made = inWorld('linux', { beside: library, files: mcpFiles, store: true }, packs);
    for (const one of ['jq', 'git', ...agents.map((each) => `command:${each}`)]) {
        made.held.add(one);
    }
    return Object.assign(made, { library, packs });
}

// value: a pack of the plugins named.
export function packOf(plugins: readonly string[]): string {
    return `kind: pack\nsummary: 'A pack.'\nplugins:\n${plugins.map((one) => `    - '${one}'\n`).join('')}`;
}

// value: the sum of every byte of a plugin's file that takes no other, as the Library gives it.
export function sourceOf(text: string): string {
    return source(encoder.encode(text), []);
}

// value: the sum of what a plugin does, which its items are marked with, its `mcpServers` file with it when it names one.
export function sumOf(text: string): string {
    const [manifest, root] = document.parse('lore', encoder.encode(text));
    if (manifest === undefined || root === null) {
        throw new Error('the plugin of the proofs is not read');
    }
    const file = mcpFiles.get(manifest.mcp?.from ?? '');
    return runs(root, file === undefined ? [] : [encoder.encode(file)]);
}

// value: the key `plugins` of a file that lists the agents and the plugin, with the documents given beside it.
export async function prepared(
    machine: Dev,
    documents: Readonly<Record<string, string>> = {},
    gone: readonly string[] = [],
): Promise<Prepared | undefined> {
    const found = (machine.part.keys ?? []).find((one) => one.name === 'plugins');
    const listed = documents.plugins ?? '["@fleet/claude","@fleet/codex","@fleet/lore"]';
    const filed = withDocuments(
        context,
        new Map(Object.entries({ ...documents, plugins: listed })),
        new Map(),
    );
    return await found?.prepare?.(filed, machine, listed, gone);
}

// value: the key named of a file of the documents given, its own document the one the documents give it.
export async function preparedKey(
    machine: Dev,
    key: string,
    documents: Readonly<Record<string, string>>,
    gone: readonly string[] = [],
): Promise<Prepared | undefined> {
    const found = (machine.part.keys ?? []).find((one) => one.name === key);
    const filed = withDocuments(context, new Map(Object.entries(documents)), new Map());
    return await found?.prepare?.(filed, machine, documents[key] ?? '', gone);
}

// value: the words of the steps the plan gives the plugin `@fleet/lore`.
export async function loreSteps(
    machine: Dev,
    documents: Readonly<Record<string, string>> = {},
): Promise<readonly string[]> {
    const plan = await prepared(machine, documents);
    return (plan?.steps ?? [])
        .map((step) => step.does())
        .filter((one) => one.startsWith('@fleet/lore:'));
}

// value: what the plan of the key leaves undone for the plugin `@fleet/lore`, and why.
export async function loreNotices(
    machine: Dev,
    documents: Readonly<Record<string, string>> = {},
): Promise<readonly string[]> {
    const plan = await prepared(machine, documents);
    return (plan?.notices ?? []).filter((one) => one.startsWith('@fleet/lore:'));
}

// value: a port of root that gives none: the steps of these plans run as the user alone.
export async function noRoot(): Promise<never> {
    return await Promise.reject(new Error('no root'));
}

// value: what a JSON file of the home holds under the keys given, read with no type assumed.
export function jsonAt(machine: Dev, path: string, ...keys: readonly string[]): unknown {
    let at: unknown = JSON.parse(machine.homeFiles.get(path) ?? '{}');
    for (const key of keys) {
        at =
            typeof at === 'object' && at !== null
                ? Object.entries(at).find(([one]) => one === key)?.[1]
                : undefined;
    }
    return at;
}

// value: whether a run of the machine is one of the scripts that write a skill or an MCP server.
export function writing(run: string): boolean {
    return run.includes(' init -q --template=') || run.includes('put "$');
}

export async function carried(
    machine: Dev,
    documents: Readonly<Record<string, string>> = {},
    worded = context,
): Promise<Error | undefined> {
    const plan = await prepared(machine, documents);
    const [, failed] = (await plan?.carry?.(worded, noRoot)) ?? [[], undefined];
    return failed;
}
