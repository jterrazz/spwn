import { serversOf } from '../servers.ts';

const encoder = new TextEncoder();

function filed(servers: string, beside = ''): string {
    return `{${beside}"mcpServers":${servers}}`;
}

const lore = (entry: string): string => filed(`{"lore":${entry}}`);
const hub = (entry: string): string => filed(`{"hub":${entry}}`);

const dollar = String.fromCodePoint(0x24);
const bearer = `Authorization: Bearer ${dollar}{VAR}`;

// invariant: the servers file of a plugin is read whole or not at all: each rule of `serversOf` is a refusal said in
// its own sentence.
describe('serversOf', () => {
    test('a uvx server at an exact version is read, its package and its words kept', () => {
        // Given - a server started by uvx at an exact version, with a word after it
        const raw = lore('{"command":"uvx","args":["lore-mcp@1.2.3","--quiet"]}');

        // When - the file is read
        const read = serversOf(encoder.encode(raw), { from: 'mcp.json' });

        // Then - the server is given, nothing said
        expect(read).toStrictEqual([
            [{ args: ['--quiet'], name: 'lore', uvx: 'lore-mcp@1.2.3' }],
            [],
        ]);
    });

    test.each([
        [
            'uvx at @latest',
            lore('{"command":"uvx","args":["lore-mcp@latest"]}'),
            {},
            'its server lore is started by "uvx" with "lore-mcp@latest": a server is started by `npx` or `uvx`, its package first at its exact version, as `@scope/name@1.2.3`',
        ],
        [
            'a bare uvx package',
            lore('{"command":"uvx","args":["lore-mcp"]}'),
            {},
            'its server lore is started by "uvx" with "lore-mcp": a server is started by `npx` or `uvx`, its package first at its exact version, as `@scope/name@1.2.3`',
        ],
        [
            'a remote server with a literal X-Api-Key',
            hub(
                '{"type":"http","url":"https://hub.example/mcp","headers":{"X-Api-Key":"literal"}}',
            ),
            {},
            `its server hub is sent the header X-Api-Key: a remote server is sent \`${bearer}\` alone`,
        ],
        [
            'a remote server with a literal bearer token',
            hub(
                '{"type":"http","url":"https://hub.example/mcp","headers":{"Authorization":"Bearer literal"}}',
            ),
            {},
            `its server hub is sent the header Authorization: a remote server is sent \`${bearer}\` alone`,
        ],
        [
            'a bearer variable under a header other than Authorization',
            hub(
                `{"type":"http","url":"https://hub.example/mcp","headers":{"X-Api-Key":"Bearer ${dollar}{VAR}"}}`,
            ),
            {},
            `its server hub is sent the header X-Api-Key: a remote server is sent \`${bearer}\` alone`,
        ],
        [
            'a variable no account gives',
            lore(`{"command":"npx","args":["lore@1.0.0"],"env":{"TOKEN":"${dollar}{TOKEN}"}}`),
            {},
            `its server lore names ${dollar}{TOKEN}, which no account of \`accounts:\` gives`,
        ],
        [
            'a key beside mcpServers',
            filed('{}', '"theme":"dark",'),
            {},
            'it holds `theme` beside `mcpServers`',
        ],
        [
            'a server with an unknown key',
            lore('{"command":"npx","args":["lore@1.0.0"],"cwd":"/"}'),
            {},
            'its server lore holds `cwd`, which a server started here does not',
        ],
        [
            'type sse with no url',
            lore('{"type":"sse","command":"npx","args":["lore@1.0.0"]}'),
            {},
            'its server lore is of the type "sse", which Spwn does not start',
        ],
        [
            'a key written twice at depth',
            lore('{"command":"npx","args":["lore@1.0.0"],"command":"sh"}'),
            {},
            'it writes the key command twice in one map',
        ],
        ['a file that is no JSON', 'not json', {}, 'it is no JSON object'],
    ])('%s refuses the plugin', (_what, raw, accounts, sentence) => {
        // Given - a servers file with one rule broken

        // When - the file is read
        const read = serversOf(encoder.encode(raw), { accounts, from: 'mcp.json' });

        // Then - no server is given, and the rule's sentence is said
        const [servers, said] = read;
        expect([
            servers,
            said.map((one) => one.replace(/^its MCP servers' file "mcp.json" is refused: /u, '')),
        ]).toStrictEqual([[], [sentence]]);
    });
});
