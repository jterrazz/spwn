import { settled } from '@spwn/test/double';

import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import {
    carried,
    claudeEntry,
    commit,
    context,
    dev,
    jsonAt,
    later,
    loreNotes,
    loreSteps,
    served,
    skilled,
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
            `https://github.com/someone/lore.git skills/lore ${commit}\n`,
            claudeEntry,
            true,
        ]);
    });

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
});
