import { settled } from '@spwn/test/double';

import { withDocuments } from '../../../../../extension/filed.ts';
import type { Prepared } from '../../../../../extension/key.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { holding } from '../__setup__/keyed.ts';
import type { inWorld } from '../__setup__/store.ts';

const context = background();

const commit = '0123456789abcdef0123456789abcdef01234567';
const later = 'fedcba9876543210fedcba9876543210fedcba98';

// value: an agent of the world, by the command it provides, already on the machine.
function agent(command: string): string {
    return `kind: plugin\nsummary: 'An agent.'\nprovides: [${command}]\napp:\n    present:\n        command: ${command}\n`;
}

// value: a plugin of one skill, taken from a repository at the commit given.
function skilled(at: string): string {
    return `kind: plugin\nsummary: 'Lore.'\nskills:\n    - name: lore\n      summary: 'Lore.'\n      from:\n          repo: someone/lore\n          path: skills/lore\n          commit: ${at}\n`;
}

// value: a plugin of one MCP server started by npx, with a secret from the account `github` when asked.
function served(secret: boolean): string {
    const secrets = secret
        ? '      secrets:\n          - { env: GITHUB_TOKEN, account: github }\n'
        : '';
    return `kind: plugin\nsummary: 'Lore.'\nmcp:\n    - name: lore\n      summary: 'Lore.'\n      npm: 'lore-mcp@1.2.3'\n${secrets}`;
}

// value: a plugin of one remote MCP server, signed in by the account `github`.
const remote =
    "kind: plugin\nsummary: 'Remote.'\nmcp:\n    - name: hub\n      summary: 'Hub.'\n      url: 'https://hub.example/mcp/'\n      secrets:\n          - { env: HUB_TOKEN, account: github }\n";

const claudeEntry = { args: ['-y', 'lore-mcp@1.2.3'], command: 'npx', type: 'stdio' };

type Dev = ReturnType<typeof inWorld>;

function dev(lore: string, agents: readonly string[] = ['claude', 'codex']): Dev {
    const beside: Record<string, string> = { '@fleet/lore': lore };
    for (const one of agents) {
        beside[`@fleet/${one}`] = agent(one);
    }
    return holding('linux', beside, ['jq', ...agents.map((one) => `command:${one}`)]);
}

// value: the key `plugins` of a file that lists the agents and the plugin, with the documents given beside it.
async function prepared(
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
async function loreSteps(
    machine: Dev,
    documents: Readonly<Record<string, string>> = {},
): Promise<readonly string[]> {
    const plan = await prepared(machine, documents);
    return (plan?.steps ?? [])
        .map((step) => step.does())
        .filter((one) => one.startsWith('@fleet/lore:'));
}

// value: a port of root that gives none: the steps of these plans run as the user alone.
async function noRoot(): Promise<never> {
    return await Promise.reject(new Error('no root'));
}

// value: what a JSON file of the home holds under the keys given, read with no type assumed.
function jsonAt(machine: Dev, path: string, ...keys: readonly string[]): unknown {
    let at: unknown = JSON.parse(machine.homeFiles.get(path) ?? '{}');
    for (const key of keys) {
        at =
            typeof at === 'object' && at !== null
                ? Object.entries(at).find(([one]) => one === key)?.[1]
                : undefined;
    }
    return at;
}

async function carried(
    machine: Dev,
    documents: Readonly<Record<string, string>> = {},
): Promise<Error | undefined> {
    const plan = await prepared(machine, documents);
    const [, failed] = (await plan?.carry?.(context, noRoot)) ?? [[], undefined];
    return failed;
}

describe('agents', () => {
    afterEach(settled);

    // invariant: a skill goes to every agent the machine's plugins provide, in that agent's own folder, from the commit
    // its plugin names.
    test('a skill is placed for each agent of the machine', async () => {
        // Given - an Ubuntu with Claude Code and Codex, and a plugin of one skill
        const machine = dev(skilled(commit));

        // When - the key is planned
        const said = await loreSteps(machine);

        // Then - the skill is placed in each agent's folder of skills
        expect(said).toStrictEqual([
            `@fleet/lore: place the skill lore for claude in ~/.claude/skills/lore, from someone/lore skills/lore at ${commit}`,
            `@fleet/lore: place the skill lore for codex in ~/.codex/skills/lore, from someone/lore skills/lore at ${commit}`,
        ]);
    });

    // invariant: a skill placed at the commit its plugin names plans nothing; one placed at another commit is placed
    // again; a folder of the owner's under its name is left, and the plan says so.
    test.each([
        [
            'placed at this commit',
            `https://github.com/someone/lore.git skills/lore ${commit}\n`,
            [],
        ],
        [
            'placed at another commit',
            `https://github.com/someone/lore.git skills/lore ${later}\n`,
            [
                `@fleet/lore: place the skill lore for claude in ~/.claude/skills/lore, from someone/lore skills/lore at ${commit}`,
            ],
        ],
        [
            "the owner's own, with no mark",
            undefined,
            [
                "@fleet/lore: ~/.claude/skills/lore is the owner's, with no mark of Spwn's: the skill lore is not placed for claude",
            ],
        ],
    ])('a skill %s', async (_what, mark, told) => {
        // Given - Claude Code's folder of the skill, with Spwn's mark or none
        const machine = dev(skilled(commit), ['claude']);
        machine.homeFiles.set('.claude/skills/lore', null);
        if (mark !== undefined) {
            machine.homeFiles.set('.claude/skills/lore/.spwn-skill', mark);
        }

        // When - the key is planned
        const said = await loreSteps(machine, { plugins: '["@fleet/claude","@fleet/lore"]' });

        // Then - only what differs is planned
        expect(said).toStrictEqual(told);
    });

    // invariant: an MCP server is written into each agent's own configuration: Claude Code's JSON by its key, every
    // other key of the owner's kept; Codex's TOML between Spwn's markers, every other line kept.
    test('an MCP server is written into each agent, every byte of the owner kept', async () => {
        // Given - Claude Code's file with the owner's own server, and Codex's with a line of his
        const machine = dev(served(false));
        machine.homeFiles.set(
            '.claude.json',
            '{"theme":"dark","mcpServers":{"mine":{"command":"mine"}}}',
        );
        machine.homeFiles.set('.codex/config.toml', 'model = "o9"\n');

        // When - the key is carried
        const failed = await carried(machine);

        // Then - his entry and his line stay, and Spwn's server is in both
        expect([
            failed,
            jsonAt(machine, '.claude.json'),
            machine.homeFiles.get('.codex/config.toml'),
        ]).toStrictEqual([
            undefined,
            { mcpServers: { lore: claudeEntry, mine: { command: 'mine' } }, theme: 'dark' },
            'model = "o9"\n# >>> spwn mcp lore >>>\n[mcp_servers.lore]\ncommand = "npx"\nargs = ["-y", "lore-mcp@1.2.3"]\n# <<< spwn mcp lore <<<\n',
        ]);
    });

    // invariant: a server written as it is now plans nothing again.
    test('an MCP server written plans nothing the second time', async () => {
        // Given - a machine where the server was carried
        const machine = dev(served(false));
        await carried(machine);

        // When - the key is planned again
        const said = await loreSteps(machine);

        // Then - nothing differs
        expect(said).toStrictEqual([]);
    });

    // invariant: an entry of the owner's under the server's name is never written over: it is left, and the plan says
    // so; a TOML table of his under that name too.
    test("an MCP server of the owner's under the same name is left, and said", async () => {
        // Given - his own `lore` in both files
        const machine = dev(served(false));
        machine.homeFiles.set('.claude.json', '{"mcpServers":{"lore":{"command":"his"}}}');
        machine.homeFiles.set('.codex/config.toml', '[mcp_servers.lore]\ncommand = "his"\n');

        // When - the key is planned
        const said = await loreSteps(machine);

        // Then - both are said, none written
        expect(said).toStrictEqual([
            "@fleet/lore: ~/.claude.json holds an MCP server lore of the owner's: it is left, and Spwn's is not written for claude",
            "@fleet/lore: ~/.codex/config.toml holds an MCP server lore of the owner's: it is left, and Spwn's is not written for codex",
        ]);
    });

    // invariant: a server whose secret comes from an account the machine does not have is given to no agent, and the
    // plan says so; with the account, its secret is written as a reference to its variable, never a value.
    test.each([
        [
            'without the account',
            {},
            [
                '@fleet/lore: the MCP server lore is skipped: this machine has no account github to give its secret',
            ],
        ],
        [
            'with the account',
            { accounts: '{"github":{"grant":"vault:github-token"}}' },
            [
                '@fleet/lore: write the MCP server lore into ~/.claude.json for claude, by its key alone',
                "@fleet/lore: write the MCP server lore into ~/.codex/config.toml for codex, between Spwn's markers",
            ],
        ],
    ])('a server with a secret, %s', async (_what, documents, told) => {
        // Given - a server signed in by the account `github`
        const machine = dev(served(true));

        // When - the key is planned
        const said = await loreSteps(machine, documents);

        // Then - it is skipped and said, or written
        expect(said).toStrictEqual(told);
    });

    // invariant: what the plan only says is never carried: a server skipped for its account runs nothing on the machine.
    test('a server skipped for its account is carried as nothing', async () => {
        // Given - a server signed in by the account `github`, which the file does not name
        const machine = dev(served(true));

        // When - the key is carried
        const failed = await carried(machine);

        // Then - nothing failed, and no run of the machine was the saying
        expect([failed, machine.ran.filter((one) => one.startsWith('/bin/sh -c :'))]).toStrictEqual(
            [undefined, []],
        );
    });

    // invariant: what is written of a secret is the name of its variable alone, in each agent's own form.
    test('a secret is written as a reference to its variable, never its value', async () => {
        // Given - a remote server and a local one, both signed in by the account `github`, which the file names
        const machine = dev(remote, ['claude', 'codex', 'gemini']);

        // When - the key is carried
        const failed = await carried(machine, {
            accounts: '{"github":{"grant":"vault:github-token"}}',
            plugins: '["@fleet/claude","@fleet/codex","@fleet/gemini","@fleet/lore"]',
        });

        // Then - each agent reads the variable by its own form, and no file holds the grant
        expect([
            failed,
            jsonAt(machine, '.claude.json', 'mcpServers', 'hub'),
            jsonAt(machine, '.gemini/settings.json', 'mcpServers', 'hub'),
            machine.homeFiles.get('.codex/config.toml'),
            [...machine.homeFiles.values()].some((text) => (text ?? '').includes('vault:')),
        ]).toStrictEqual([
            undefined,
            {
                headers: { Authorization: `Bearer \${HUB_TOKEN}` },
                type: 'http',
                url: 'https://hub.example/mcp/',
            },
            {
                headers: { Authorization: 'Bearer $HUB_TOKEN' },
                httpUrl: 'https://hub.example/mcp/',
            },
            '# >>> spwn mcp hub >>>\n[mcp_servers.hub]\nurl = "https://hub.example/mcp/"\nbearer_token_env_var = "HUB_TOKEN"\n# <<< spwn mcp hub <<<\n',
            false,
        ]);
    });

    // invariant: a JSON configuration is written by jq; a machine with none, and no plugin of the plan that provides it,
    // writes no server there, and the plan says so.
    test('a machine without jq writes no JSON server, and says so', async () => {
        // Given - Claude Code alone, and no jq
        const machine = dev(served(false), ['claude']);
        machine.held.delete('jq');

        // When - the key is planned
        const said = await loreSteps(machine, { plugins: '["@fleet/claude","@fleet/lore"]' });

        // Then - it is said
        expect(said).toStrictEqual([
            '@fleet/lore: the machine has no `jq`, which writes the MCP server lore into ~/.claude.json: a plugin that provides `jq` brings it',
        ]);
    });

    // invariant: skills and servers on a machine with no agent go nowhere, and nothing is planned for them.
    test('a machine with no agent plans nothing for them', async () => {
        // Given - no agent
        const machine = dev(skilled(commit), []);

        // When - the plugin alone is planned
        const said = await loreSteps(machine, { plugins: '["@fleet/lore"]' });

        // Then - nothing
        expect(said).toStrictEqual([]);
    });

    // invariant: a plugin taken back takes back what Spwn placed of it, and nothing of the owner's: a skill whose folder
    // holds no mark and an entry that is not the one Spwn wrote stay.
    test('a plugin taken back takes back only what Spwn placed', async () => {
        // Given - the skill and the server carried for Claude Code, then a skill folder of the owner's for Codex
        const both = `${skilled(commit)}mcp:\n    - name: lore\n      summary: 'Lore.'\n      npm: 'lore-mcp@1.2.3'\n`;
        const machine = dev(both);
        await carried(machine, { plugins: '["@fleet/claude","@fleet/lore"]' });
        machine.homeFiles.set('.codex/skills/lore', null);

        // When - the file drops the plugin and the key takes it back
        const plan = await prepared(machine, { plugins: '["@fleet/claude","@fleet/codex"]' }, [
            '@fleet/lore',
        ]);
        await plan?.carry?.(context, noRoot);

        // Then - Claude Code's skill and entry are gone, the owner's folder stays
        expect([
            plan?.removes.map((one) => one.steps.map((step) => step.does())),
            machine.homeFiles.has('.claude/skills/lore'),
            jsonAt(machine, '.claude.json', 'mcpServers'),
            machine.homeFiles.has('.codex/skills/lore'),
        ]).toStrictEqual([
            [
                [
                    '@fleet/lore: take back the skill lore of claude from ~/.claude/skills/lore, where Spwn placed it',
                    '@fleet/lore: take back the MCP server lore from ~/.claude.json of claude, as Spwn wrote it',
                ],
            ],
            false,
            {},
            true,
        ]);
    });
});
