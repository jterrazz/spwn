import { settled } from '@spwn/test/double';

import { carried, dev, loreNotices, loreSteps, served } from '../../../__tests__/plugin/agented.ts';

const owners =
    "@fleet/lore: ~/.codex/config.toml holds an MCP server lore of the owner's: it is left, and Spwn's is not written for codex";
const unsure =
    "@fleet/lore: ~/.codex/config.toml holds `mcp_servers` in a form Spwn does not read for sure, which may hold an MCP server lore of the owner's: the file is left as it is, and Spwn's is not written for codex";
const writes =
    "@fleet/lore: write the MCP server lore into ~/.codex/config.toml for codex, between Spwn's markers";
const documents = { plugins: '["@fleet/codex","@fleet/lore"]' };

describe('tables', () => {
    afterEach(settled);

    // invariant: outside Spwn's blocks, Codex's file holds the owner's server in every form TOML writes it, and a form
    // Spwn does not read for sure counts as his: the file is left byte for byte, and the note says why, so Spwn never
    // writes a second table under his name.
    test.each([
        ['a bare table', '[mcp_servers.lore]\ncommand = "his"\n', owners],
        ['a quoted table', '[mcp_servers."lore"]\ncommand = "his"\n', owners],
        ['a literal quoted table', '[mcp_servers.\'lore\']\ncommand = "his"\n', owners],
        ['a table with inner spaces', '[ mcp_servers . lore ]\ncommand = "his"\n', owners],
        ['a table with a trailing comment', '[mcp_servers.lore] # mine\ncommand = "his"\n', owners],
        ['a sub-table alone', '[mcp_servers.lore.env]\nTOKEN = "x"\n', owners],
        ['a key under [mcp_servers]', '[mcp_servers]\nlore = { command = "his" }\n', owners],
        [
            'a quoted key under [mcp_servers]',
            '[mcp_servers]\n"lore" = { command = "his" }\n',
            owners,
        ],
        ['a dotted key under [mcp_servers]', '[mcp_servers]\nlore.command = "his"\n', owners],
        ['a dotted key at the root', 'mcp_servers.lore.command = "his"\n', owners],
        ['a quoted dotted key at the root', '"mcp_servers"."lore".command = "his"\n', owners],
        [
            'the servers given whole inline',
            'mcp_servers = { other = { command = "his" } }\n',
            unsure,
        ],
        ['an array of server tables', '[[mcp_servers]]\ncommand = "his"\n', unsure],
        ['a header Spwn does not read', '[mcp_servers.lore\ncommand = "his"\n', unsure],
        [
            "another server's markers out of their pairs",
            '# >>> spwn mcp other >>>\n[mcp_servers.lore]\ncommand = "his"\n',
            unsure,
        ],
        [
            "a start of Spwn's inside another block",
            '# >>> spwn mcp other >>>\n[mcp_servers.other]\n# >>> spwn mcp more >>>\n[mcp_servers.more]\n# <<< spwn mcp more <<<\n',
            unsure,
        ],
        [
            "an end of Spwn's with no start before it",
            '[mcp_servers.other]\ncommand = "his"\n# <<< spwn mcp other <<<\n',
            unsure,
        ],
    ])('%s is the owner’s, left byte for byte', async (_what, toml, note) => {
        // Given - Codex's file with his lines, in the form given
        const machine = dev(served(false), ['codex']);
        const his = `model = "o9"\n${toml}`;
        machine.homeFiles.set('.codex/config.toml', his);

        // When - the key is planned and carried
        const said = [await loreSteps(machine, documents), await loreNotices(machine, documents)];
        const failed = await carried(machine, documents);

        // Then - no step, the note, and the file as it was
        expect([said, failed, machine.homeFiles.get('.codex/config.toml')]).toStrictEqual([
            [[], [note]],
            undefined,
            his,
        ]);
    });

    // invariant: what only looks like the server's name is no claim of his: another server, the same name under another
    // table, a key of another server's table, or a header inside a multi-line string or array leave the server written.
    test.each([
        ['another server', '[mcp_servers.lorex]\ncommand = "his"\n'],
        ['the name under another table', '[profile]\nmcp_servers.lore.command = "his"\n'],
        ['a key of another server', '[mcp_servers.other]\nlore = "x"\n'],
        ['a multi-line string', 'notes = """\n[mcp_servers.lore]\n"""\n'],
        ['a multi-line array', 'pairs = [\n  [ "mcp_servers", "lore" ],\n]\n'],
    ])('%s leaves the server written', async (_what, toml) => {
        // Given - Codex's file with lines that name no server lore of his
        const machine = dev(served(false), ['codex']);
        machine.homeFiles.set('.codex/config.toml', `model = "o9"\n${toml}`);

        // When - the key is planned
        const said = [await loreSteps(machine, documents), await loreNotices(machine, documents)];

        // Then - the server is written, and nothing is noted
        expect(said).toStrictEqual([[writes], []]);
    });
});
