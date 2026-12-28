import { settled } from '@spwn/test/double';

import {
    agent,
    carried,
    claudeEntry,
    commit,
    context,
    dev,
    jsonAt,
    later,
    loreNotices,
    loreSteps,
    mcp,
    noRoot,
    npx,
    packOf,
    prepared,
    preparedKey,
    remote,
    served,
    skilled,
    sourceOf,
    sumOf,
} from '../../../__tests__/plugin/agented.ts';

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
            `@fleet/lore: place the skill lore for codex in ~/.agents/skills/lore, from someone/lore skills/lore at ${commit}`,
        ]);
    });

    // invariant: a skill placed at the commit its plugin names plans nothing; one placed at another commit is placed
    // again, over the one Spwn placed; a folder of the owner's under its name is left, and the plan's notices say so.
    test.each([
        [
            'placed at this commit',
            `https://github.com/someone/lore.git skills/lore ${commit} @fleet/lore ${sumOf(skilled(commit))}\n`,
            [],
            [],
        ],
        [
            'placed at another commit',
            `https://github.com/someone/lore.git skills/lore ${later}\n`,
            [
                `@fleet/lore: place the skill lore for claude in ~/.claude/skills/lore, from someone/lore skills/lore at ${commit}, over the one Spwn placed before`,
            ],
            [],
        ],
        [
            "the owner's own, with no mark",
            undefined,
            [],
            [
                "@fleet/lore: ~/.claude/skills/lore is the owner's, with no mark of Spwn's: the skill lore is not placed for claude",
            ],
        ],
    ])('a skill %s', async (_what, mark, steps, notices) => {
        // Given - Claude Code's folder of the skill, with Spwn's mark or none
        const machine = dev(skilled(commit), ['claude']);
        machine.homeFiles.set('.claude/skills/lore', null);
        if (mark !== undefined) {
            machine.homeFiles.set('.claude/skills/lore/.spwn-skill', mark);
        }

        // When - the key is planned
        const documents = { plugins: '["@fleet/claude","@fleet/lore"]' };
        const said = [await loreSteps(machine, documents), await loreNotices(machine, documents)];

        // Then - only what differs is planned, and what is left is a notice
        expect(said).toStrictEqual([steps, notices]);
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
            `model = "o9"\n# >>> spwn mcp lore >>>\n# spwn plugin @fleet/lore ${sumOf(served(false))}\n[mcp_servers.lore]\ncommand = "npx"\nargs = ["-y", "lore-mcp@1.2.3"]\n# <<< spwn mcp lore <<<\n`,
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
        const said = [await loreSteps(machine), await loreNotices(machine)];

        // Then - both are said, none written
        expect(said).toStrictEqual([
            [],
            [
                "@fleet/lore: ~/.claude.json holds an MCP server lore of the owner's: it is left, and Spwn's is not written for claude",
                "@fleet/lore: ~/.codex/config.toml holds an MCP server lore of the owner's: it is left, and Spwn's is not written for codex",
            ],
        ]);
    });

    // invariant: a server whose secret comes from an account the machine does not have is given to no agent, and the
    // plan says so; with the account, its secret is written as a reference to its variable, never a value.
    test.each([
        [
            'without the account',
            {},
            [],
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
            [],
        ],
    ])('a server with a secret, %s', async (_what, documents, steps, notices) => {
        // Given - a server signed in by the account `github`
        const machine = dev(served(true));

        // When - the key is planned
        const said = [await loreSteps(machine, documents), await loreNotices(machine, documents)];

        // Then - it is skipped and noted, or written
        expect(said).toStrictEqual([steps, notices]);
    });

    // invariant: a machine whose plan only tells what it leaves is what its file declares: the key answers no step, the
    // first time and every time after, so neither a diff nor a night sees anything to do.
    test('a server skipped for its account plans no step, the second time too', async () => {
        // Given - a server signed in by the account `github`, which the file does not name, carried once
        const machine = dev(served(true));
        await carried(machine);

        // When - the key is planned again
        const plan = await prepared(machine);

        // Then - no step, and the skip as a notice
        expect([plan?.steps.map((step) => step.does()), plan?.notices]).toStrictEqual([
            [],
            [
                '@fleet/lore: the MCP server lore is skipped: this machine has no account github to give its secret',
            ],
        ]);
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
            `# >>> spwn mcp hub >>>\n# spwn plugin @fleet/lore ${sumOf(remote)}\n[mcp_servers.hub]\nurl = "https://hub.example/mcp/"\nbearer_token_env_var = "HUB_TOKEN"\n# <<< spwn mcp hub <<<\n`,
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
        const documents = { plugins: '["@fleet/claude","@fleet/lore"]' };
        const said = [await loreSteps(machine, documents), await loreNotices(machine, documents)];

        // Then - it is noted
        expect(said).toStrictEqual([
            [],
            [
                '@fleet/lore: the machine has no `jq`, which writes the MCP server lore into ~/.claude.json: a plugin that provides `jq` brings it',
            ],
        ]);
    });

    // invariant: a skill is fetched by git; a machine with none, and no plugin of the plan that provides it, places no
    // skill, and the plan says so; a plugin of the plan that provides it brings it before the skill is placed.
    test.each([
        [
            'and no plugin that provides it',
            '["@fleet/claude","@fleet/lore"]',
            [],
            [
                '@fleet/lore: the machine has no `git`, which fetches the skill lore for claude: a plugin that provides `git` brings it',
            ],
        ],
        [
            'and a plugin of the plan that provides it',
            '["@fleet/claude","@fleet/git","@fleet/lore"]',
            [
                `@fleet/lore: place the skill lore for claude in ~/.claude/skills/lore, from someone/lore skills/lore at ${commit}`,
            ],
            [],
        ],
    ])('a machine without git, %s', async (_what, plugins, steps, notices) => {
        // Given - Claude Code alone, no git, and a plugin that would install it
        const machine = dev(skilled(commit), ['claude']);
        machine.held.delete('git');
        machine.library.set(
            '@fleet/git',
            "kind: plugin\nsummary: 'Git.'\nprovides: [git]\napp:\n    install:\n        apt:\n            - git\n",
        );

        // When - the key is planned
        const documents = { plugins };
        const said = [await loreSteps(machine, documents), await loreNotices(machine, documents)];

        // Then - noted, or placed after git
        expect(said).toStrictEqual([steps, notices]);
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
        const both = `${skilled(commit)}${mcp({ lore: npx('lore-mcp@1.2.3') })}`;
        const machine = dev(both);
        await carried(machine, { plugins: '["@fleet/claude","@fleet/lore"]' });
        machine.homeFiles.set('.agents/skills/lore', null);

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
            machine.homeFiles.has('.agents/skills/lore'),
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

    // invariant: what a plugin the key `plugins` installs says with no step is said once, by that key: the key `packs`,
    // whose pack holds the same plugin, plans nothing of it and says nothing of it, though it plans no step at all.
    test('a plugin under both keys that only says something is told by the key plugins alone', async () => {
        // Given - @fleet/lore, whose one skill names no repository, under `plugins:` and in the pack `kit`
        const machine = dev(
            "kind: plugin\nsummary: 'Lore.'\nskills:\n    - {name: lore, summary: 'Lore.'}\n",
        );
        machine.packs.set('kit', packOf(['@fleet/lore']));
        for (const one of ['claude', 'codex']) {
            machine.shelf.lay(
                `@fleet/${one} on dev`,
                `{"kind":"install","machine":"dev","plugin":"@fleet/${one}","way":"apt","names":["${one}"],"added":["${one}"],"source":"${sourceOf(agent(one))}"}`,
            );
        }
        const file = {
            packs: '["kit"]',
            plugins: '["@fleet/claude","@fleet/codex","@fleet/lore"]',
        };

        // When - each key of the file is planned
        const plugins = await preparedKey(machine, 'plugins', file);
        const packs = await preparedKey(machine, 'packs', file);

        // Then - no step in either key; the key `plugins` says it for each agent, the key `packs` says nothing
        const nowhere =
            '@fleet/lore: the skill lore names no repository it is taken from, so nothing places it';
        expect([
            plugins?.steps.length,
            packs?.steps.length,
            plugins?.notices,
            packs?.notices,
        ]).toStrictEqual([0, 0, [nowhere, nowhere], []]);
    });
});
