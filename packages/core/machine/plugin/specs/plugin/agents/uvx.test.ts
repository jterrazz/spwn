import { settled } from '@spwn/test/double';

import { carried, dev, jsonAt, mcp, sumOf } from '../../../__tests__/plugin/agented.ts';

describe('uvx', () => {
    afterEach(settled);

    // invariant: a server started by `uvx` at an exact version is written as `uvx`, its package first, into each
    // agent's own configuration.
    test('a uvx server is written into each agent with command uvx', async () => {
        // Given - a plugin whose one server is started by uvx at an exact version
        const lore = `kind: plugin\nsummary: 'Lore.'\n${mcp({ lore: { args: ['lore-mcp@1.2.3'], command: 'uvx' } })}`;
        const machine = dev(lore);

        // When - the key is carried
        const failed = await carried(machine);

        // Then - Claude Code's entry and Codex's block both say uvx
        expect([
            failed,
            jsonAt(machine, '.claude.json', 'mcpServers', 'lore'),
            machine.homeFiles.get('.codex/config.toml'),
        ]).toStrictEqual([
            undefined,
            { args: ['lore-mcp@1.2.3'], command: 'uvx', type: 'stdio' },
            `# >>> spwn mcp lore >>>\n# spwn plugin @fleet/lore ${sumOf(lore)}\n[mcp_servers.lore]\ncommand = "uvx"\nargs = ["lore-mcp@1.2.3"]\n# <<< spwn mcp lore <<<\n`,
        ]);
    });
});
