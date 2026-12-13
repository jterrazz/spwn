import { withDocuments } from '../../../../../../extension/filed.ts';
import type { Prepared } from '../../../../../../extension/key.ts';
import { background } from '../../../../../../kernel/confirmation/context.ts';
import { holding } from '../../__setup__/keyed.ts';
import type { inWorld } from '../../__setup__/store.ts';

export const context = background();

export const commit = '0123456789abcdef0123456789abcdef01234567';
export const later = 'fedcba9876543210fedcba9876543210fedcba98';

// value: an agent of the world, by the command it provides, already on the machine.
export function agent(command: string): string {
    return `kind: plugin\nsummary: 'An agent.'\nprovides: [${command}]\napp:\n    present:\n        command: ${command}\n`;
}

// value: a plugin of one skill, taken from a repository at the commit given.
export function skilled(at: string): string {
    return `kind: plugin\nsummary: 'Lore.'\nskills:\n    - name: lore\n      summary: 'Lore.'\n      from:\n          repo: someone/lore\n          path: skills/lore\n          commit: ${at}\n`;
}

// value: a plugin of one MCP server started by npx, with a secret from the account `github` when asked.
export function served(secret: boolean): string {
    const secrets = secret
        ? '      secrets:\n          - { env: GITHUB_TOKEN, account: github }\n'
        : '';
    return `kind: plugin\nsummary: 'Lore.'\nmcp:\n    - name: lore\n      summary: 'Lore.'\n      npm: 'lore-mcp@1.2.3'\n${secrets}`;
}

// value: a plugin of one remote MCP server, signed in by the account `github`.
export const remote =
    "kind: plugin\nsummary: 'Remote.'\nmcp:\n    - name: hub\n      summary: 'Hub.'\n      url: 'https://hub.example/mcp/'\n      secrets:\n          - { env: HUB_TOKEN, account: github }\n";

export const claudeEntry = { args: ['-y', 'lore-mcp@1.2.3'], command: 'npx', type: 'stdio' };

export type Dev = ReturnType<typeof inWorld>;

export function dev(lore: string, agents: readonly string[] = ['claude', 'codex']): Dev {
    const beside: Record<string, string> = { '@fleet/lore': lore };
    for (const one of agents) {
        beside[`@fleet/${one}`] = agent(one);
    }
    return holding('linux', beside, ['jq', ...agents.map((one) => `command:${one}`)]);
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
export async function loreNotes(
    machine: Dev,
    documents: Readonly<Record<string, string>> = {},
): Promise<readonly string[]> {
    const plan = await prepared(machine, documents);
    return (plan?.notes ?? []).filter((one) => one.startsWith('@fleet/lore:'));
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
    return run.includes('git init') || run.includes('put "$');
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
