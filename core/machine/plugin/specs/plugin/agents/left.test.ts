import { settled } from '@spwn/test/double';

import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import {
    agent,
    carried,
    claudeEntry,
    commit,
    context,
    dev,
    jsonAt,
    later,
    loreNotes,
    loreSteps,
    noRoot,
    prepared,
    served,
    skilled,
    sumOf,
    writing,
} from './__setup__/agented.ts';

describe('left', () => {
    afterEach(settled);

    // invariant: what Spwn placed and now writes otherwise, a skill at another commit or a server's entry or block
    // changed, is a change of the plugin: with no word given, as at night, the carry is `plugins.source-changed` and
    // nothing runs; the word given to the day's apply carries it (DECISIONS of 2026-12-10, FLEET-CONSENT).
    test('a skill at another commit and a changed server run only on the word given', async () => {
        // Given - a skill Spwn placed at an older commit, and a server it wrote with another version, in both agents
        const both = `${skilled(commit)}mcp:\n    - name: lore\n      summary: 'Lore.'\n      npm: 'lore-mcp@1.2.3'\n`;
        const machine = dev(both);
        const older = { args: ['-y', 'lore-mcp@1.0.0'], command: 'npx', type: 'stdio' };
        machine.homeFiles.set('.claude/skills/lore', null);
        machine.homeFiles.set(
            '.claude/skills/lore/.spwn-skill',
            `https://github.com/someone/lore.git skills/lore ${later}\n`,
        );
        machine.homeFiles.set('.claude.json', JSON.stringify({ mcpServers: { lore: older } }));
        machine.homeFiles.set('.claude/spwn-mcp.json', JSON.stringify({ lore: older }));
        machine.homeFiles.set(
            '.codex/config.toml',
            '# >>> spwn mcp lore >>>\n[mcp_servers.lore]\ncommand = "npx"\nargs = ["-y", "lore-mcp@1.0.0"]\n# <<< spwn mcp lore <<<\n',
        );
        const documents = { plugins: '["@fleet/claude","@fleet/codex","@fleet/lore"]' };

        // When - the key is carried with no word, then with the word given
        const start = machine.ran.length;
        const night = await carried(machine, documents);
        const atNight = machine.ran.slice(start).filter(writing);
        const day = await carried(machine, documents, given(context));

        // Then - the night is refused before anything ran; the day writes the new commit and the new entries
        expect([
            night?.message,
            atNight,
            day,
            machine.homeFiles.get('.claude/skills/lore/.spwn-skill'),
            jsonAt(machine, '.claude.json', 'mcpServers', 'lore'),
            machine.homeFiles.get('.codex/config.toml')?.includes('lore-mcp@1.2.3'),
        ]).toStrictEqual([
            "plugins.source-changed: @fleet/lore: it changed since its install, and its new steps run only on the word given to the day's apply of the plan that shows it, which the night never gives",
            [],
            undefined,
            `https://github.com/someone/lore.git skills/lore ${commit} @fleet/lore ${sumOf(both)}\n`,
            claudeEntry,
            true,
        ]);
    });

    // invariant: a plugin of skills or MCP servers alone keeps no record: the sum each item it placed keeps is its
    // record, so a file of it that changed plans every step it adds, a new server, a new skill, or a server renamed with
    // its old entry taken back, as a change, which runs only on the word given to the day's apply (DECISIONS of
    // 2026-12-10, FLEET-CONSENT).
    test.each([
        [
            'an MCP-only plugin whose file gains a server',
            served(false),
            `${served(false)}    - name: more\n      summary: 'More.'\n      npm: 'more-mcp@2.0.0'\n`,
            ['more', 'lore'],
        ],
        [
            'an MCP-only plugin whose server now runs another package under another name',
            served(false),
            "kind: plugin\nsummary: 'Lore.'\nmcp:\n    - name: other\n      summary: 'Other.'\n      npm: 'other@1.0.0'\n",
            ['other'],
        ],
        [
            'a plugin of skills alone whose file gains a skill',
            skilled(commit),
            `${skilled(commit)}    - name: more\n      summary: 'More.'\n      from:\n          repo: someone/more\n          path: skills/more\n          commit: ${later}\n`,
            [],
        ],
    ])(
        '%s is a change, refused at night and carried on the word',
        async (_what, first, then, servers) => {
            // Given - the plugin carried once on the day, then its file changed at its source
            const machine = dev(first);
            const documents = { plugins: '["@fleet/claude","@fleet/codex","@fleet/lore"]' };
            await carried(machine, documents, given(context));
            machine.library.set('@fleet/lore', then);
            const before = new Map(machine.homeFiles);

            // When - the key is carried with no word, then with the word given
            const start = machine.ran.length;
            const night = await carried(machine, documents);
            const atNight = machine.ran.slice(start).filter(writing);
            const unchanged = [...machine.homeFiles].every(
                ([path, text]) => before.get(path) === text,
            );
            const day = await carried(machine, documents, given(context));

            // Then - the night is refused before anything ran; the day writes the file as it is now, and only that
            const claude = jsonAt(machine, '.claude.json', 'mcpServers');
            expect([
                night?.message,
                atNight,
                unchanged,
                day,
                Object.keys(typeof claude === 'object' && claude !== null ? claude : {}).toSorted(),
                servers.every((name) =>
                    (machine.homeFiles.get('.codex/config.toml') ?? '').includes(
                        `[mcp_servers.${name}]`,
                    ),
                ),
                machine.homeFiles.get('.codex/config.toml')?.includes('spwn mcp lore') ?? false,
                machine.homeFiles.get('.claude/skills/more/.spwn-skill') ?? '',
                await loreSteps(machine, documents),
            ]).toStrictEqual([
                "plugins.source-changed: @fleet/lore: it changed since its install, and its new steps run only on the word given to the day's apply of the plan that shows it, which the night never gives",
                [],
                true,
                undefined,
                servers.toSorted(),
                true,
                servers.includes('lore'),
                servers.length === 0
                    ? `https://github.com/someone/more.git skills/more ${later} @fleet/lore ${sumOf(then)}\n`
                    : '',
                [],
            ]);
        },
    );

    // invariant: Spwn's markers of a server's block out of their pairs, a start with no end or an end before its start,
    // leave the file as it is: the plan writes nothing there and its notes say why.
    test.each([
        ['a start with no end', '# >>> spwn mcp lore >>>\n[mcp_servers.mine]\ncommand = "mine"\n'],
        [
            'an end before its start',
            '# <<< spwn mcp lore <<<\n[profile.x]\n# >>> spwn mcp lore >>>\n',
        ],
    ])("markers of Spwn's out of their pairs leave the file: %s", async (_what, block) => {
        // Given - Codex's file with his lines around markers out of their pairs
        const machine = dev(served(false), ['codex']);
        machine.homeFiles.set('.codex/config.toml', `model = "o9"\n${block}`);

        // When - the key is planned and carried
        const documents = { plugins: '["@fleet/codex","@fleet/lore"]' };
        const said = [await loreSteps(machine, documents), await loreNotes(machine, documents)];
        const failed = await carried(machine, documents);

        // Then - nothing is written, his lines stay, and the note says why
        expect([said, failed, machine.homeFiles.get('.codex/config.toml')]).toStrictEqual([
            [
                [],
                [
                    "@fleet/lore: ~/.codex/config.toml holds Spwn's markers of the MCP server lore out of their pairs: the file is left as it is, and the server is not written for codex until the markers are mended by hand",
                ],
            ],
            undefined,
            `model = "o9"\n${block}`,
        ]);
    });

    // invariant: an agent Spwn knows and does not serve yet gets none of the skills and servers, and the plan says so.
    test('an agent Spwn does not serve yet, OpenCode, gets nothing, and the plan says so', async () => {
        // Given - OpenCode alone, and a plugin of one skill
        const machine = dev(skilled(commit), ['opencode']);

        // When - the key is planned
        const documents = { plugins: '["@fleet/opencode","@fleet/lore"]' };
        const said = [await loreSteps(machine, documents), await loreNotes(machine, documents)];

        // Then - no step, and a note
        expect(said).toStrictEqual([
            [],
            [
                '@fleet/lore: opencode is on the machine, and Spwn does not write its skills and MCP servers yet: it gets none of them',
            ],
        ]);
    });

    // invariant: a plugin taken back is taken back by what the machine says, not by its file: one the Library no longer
    // gives, or whose file gives no skill and no server any more, still takes back every skill, JSON entry and TOML block
    // whose mark, ledger or block names it, and leaves the owner's.
    test.each([
        ['a plugin dropped from the file whose manifest is gone from the Library', undefined],
        [
            'a plugin dropped from the file whose file dropped every item',
            "kind: plugin\nsummary: 'Lore.'\n",
        ],
    ])('%s takes back what Spwn placed of it alone', async (_what, then) => {
        // Given - the skill and the server carried for both agents beside the owner's own skill, entry and table
        const both = `${skilled(commit)}mcp:\n    - name: lore\n      summary: 'Lore.'\n      npm: 'lore-mcp@1.2.3'\n`;
        const machine = dev(both);
        const his = 'model = "o9"\n[mcp_servers.mine]\ncommand = "his"\n';
        machine.homeFiles.set('.claude.json', '{"mcpServers":{"mine":{"command":"his"}}}');
        machine.homeFiles.set('.codex/config.toml', his);
        machine.homeFiles.set('.claude/skills/own', null);
        await carried(machine, { plugins: '["@fleet/claude","@fleet/codex","@fleet/lore"]' });
        if (then === undefined) {
            machine.library.delete('@fleet/lore');
        } else {
            machine.library.set('@fleet/lore', then);
        }

        // When - the file drops the plugin and the key takes it back
        const plan = await prepared(machine, { plugins: '["@fleet/claude","@fleet/codex"]' }, [
            '@fleet/lore',
        ]);
        const failed = await plan?.carry?.(context, noRoot);

        // Then - Spwn's skill, entry and block are gone from both agents, and every byte of the owner's stays
        expect([
            failed?.[1],
            plan?.removes.map((one) => one.steps.map((step) => step.does())),
            machine.homeFiles.has('.claude/skills/lore'),
            machine.homeFiles.has('.codex/skills/lore'),
            machine.homeFiles.has('.claude/skills/own'),
            jsonAt(machine, '.claude.json', 'mcpServers'),
            jsonAt(machine, '.claude/spwn-mcp.json', 'lore'),
            machine.homeFiles.get('.codex/config.toml'),
        ]).toStrictEqual([
            undefined,
            [
                [
                    '@fleet/lore: take back the skill lore of claude from ~/.claude/skills/lore, where Spwn placed it',
                    '@fleet/lore: take back the MCP server lore from ~/.claude.json of claude, as Spwn wrote it',
                    '@fleet/lore: take back the skill lore of codex from ~/.codex/skills/lore, where Spwn placed it',
                    '@fleet/lore: take back the block of the MCP server lore from ~/.codex/config.toml of codex',
                ],
            ],
            false,
            false,
            true,
            { mine: { command: 'his' } },
            undefined,
            his,
        ]);
    });

    // invariant: a plugin still in the file whose file dropped every skill and server is a change: what Spwn placed of
    // it is planned to be taken back, refused at night (`plugins.source-changed`), taken back on the word given to the
    // day's apply with every byte of the owner's left, and then plans nothing (DECISIONS of 2026-12-10, FLEET-CONSENT).
    test('a plugin kept in the file whose file dropped every item is taken back on the word', async () => {
        // Given - an app with a skill and a server carried for both agents beside the owner's own skill, entry and table
        const app = agent('lore');
        const both = `${app}${skilled(commit).slice(skilled(commit).indexOf('skills:'))}mcp:\n    - name: lore\n      summary: 'Lore.'\n      npm: 'lore-mcp@1.2.3'\n`;
        const machine = dev(both);
        machine.held.add('command:lore');
        const his = 'model = "o9"\n[mcp_servers.mine]\ncommand = "his"\n';
        machine.homeFiles.set('.claude.json', '{"mcpServers":{"mine":{"command":"his"}}}');
        machine.homeFiles.set('.codex/config.toml', his);
        machine.homeFiles.set('.claude/skills/own', null);
        const documents = { plugins: '["@fleet/claude","@fleet/codex","@fleet/lore"]' };
        await carried(machine, documents, given(context));
        machine.library.set('@fleet/lore', app);

        // When - the key is planned, carried with no word, then with the word given, then planned again
        const planned = await loreSteps(machine, documents);
        const start = machine.ran.length;
        const night = await carried(machine, documents);
        const atNight = machine.ran.slice(start).filter(writing);
        const kept = machine.homeFiles.has('.claude/skills/lore');
        const day = await carried(machine, documents, given(context));

        // Then - the take-back is planned and refused at night; the day takes back Spwn's items alone, then plans none
        expect([
            planned,
            night?.message,
            atNight,
            kept,
            day,
            machine.homeFiles.has('.claude/skills/lore'),
            machine.homeFiles.has('.codex/skills/lore'),
            machine.homeFiles.has('.claude/skills/own'),
            jsonAt(machine, '.claude.json'),
            jsonAt(machine, '.claude/spwn-mcp.json', 'lore'),
            machine.homeFiles.get('.codex/config.toml'),
            await loreSteps(machine, documents),
            await loreNotes(machine, documents),
        ]).toStrictEqual([
            [
                '@fleet/lore: take back the skill lore of claude from ~/.claude/skills/lore, where Spwn placed it',
                '@fleet/lore: take back the MCP server lore from ~/.claude.json of claude, as Spwn wrote it',
                '@fleet/lore: take back the skill lore of codex from ~/.codex/skills/lore, where Spwn placed it',
                '@fleet/lore: take back the block of the MCP server lore from ~/.codex/config.toml of codex',
            ],
            "plugins.source-changed: @fleet/lore: it changed since its install, and its new steps run only on the word given to the day's apply of the plan that shows it, which the night never gives",
            [],
            true,
            undefined,
            false,
            false,
            true,
            { mcpServers: { mine: { command: 'his' } } },
            undefined,
            his,
            [],
            [],
        ]);
    });

    // invariant: a skill's name read back from a mark is held to a manifest's form before anything is taken back by it:
    // a forged mark one folder up, read as the skill `..`, removes nothing.
    test('a forged mark named `..` takes nothing back', async () => {
        // Given - the skill carried for Claude Code, then a mark of Spwn's that climbs out of its folder of skills
        const machine = dev(skilled(commit), ['claude']);
        await carried(machine, { plugins: '["@fleet/claude","@fleet/lore"]' });
        const forged = `https://github.com/someone/lore.git skills/lore ${commit} @fleet/lore ${sumOf(skilled(commit))}\n`;
        machine.homeFiles.set('.claude/skills/../.spwn-skill', forged);

        // When - the file drops the plugin and the key takes it back
        const plan = await prepared(machine, { plugins: '["@fleet/claude"]' }, ['@fleet/lore']);
        await plan?.carry?.(context, noRoot);

        // Then - the skill alone is taken back, and the forged mark stays where it is
        expect([
            plan?.removes.map((one) => one.steps.map((step) => step.does())),
            machine.homeFiles.get('.claude/skills/../.spwn-skill'),
        ]).toStrictEqual([
            [
                [
                    '@fleet/lore: take back the skill lore of claude from ~/.claude/skills/lore, where Spwn placed it',
                ],
            ],
            forged,
        ]);
    });
});
