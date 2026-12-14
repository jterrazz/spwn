import { settled } from '@spwn/test/double';

import {
    carried,
    claudeEntry,
    context,
    dev,
    jsonAt,
    loreSteps,
    noRoot,
    prepared,
    served,
    sumOf,
} from './__setup__/agented.ts';

const documents = { plugins: '["@fleet/claude","@fleet/lore"]' };

describe('cut', () => {
    afterEach(settled);

    // invariant: a replacement cut between the ledger and the file leaves the ledger holding the entry it replaces
    // (`was`) beside the new one: the file's entry is then Spwn's, never the owner's, and the next carry writes the new
    // entry over it and clears `was`.
    test('a server replaced and cut short is written again over the entry it replaced', async () => {
        // Given - the ledger says the new entry with the older one as `was`, and the file still holds the older one
        const machine = dev(served(false), ['claude']);
        const older = { args: ['-y', 'lore-mcp@1.0.0'], command: 'npx', type: 'stdio' };
        const owner = { plugin: '@fleet/lore', sum: sumOf(served(false)) };
        machine.homeFiles.set('.claude.json', JSON.stringify({ mcpServers: { lore: older } }));
        machine.homeFiles.set(
            '.claude/spwn-mcp.json',
            JSON.stringify({ lore: { entry: claudeEntry, was: older, ...owner } }),
        );

        // When - the key is planned, then carried
        const planned = await loreSteps(machine, documents);
        const failed = await carried(machine, documents);

        // Then - the entry is written, no notice says it is the owner's, and the ledger forgets `was`
        expect([
            planned,
            failed,
            jsonAt(machine, '.claude.json', 'mcpServers', 'lore'),
            jsonAt(machine, '.claude/spwn-mcp.json', 'lore'),
        ]).toStrictEqual([
            [
                '@fleet/lore: write the MCP server lore into ~/.claude.json for claude, by its key alone',
            ],
            undefined,
            claudeEntry,
            { entry: claudeEntry, ...owner },
        ]);
    });

    // invariant: an entry Spwn wrote is taken back by jq; a machine with none leaves it, and the plan says so.
    test('a server taken back on a machine without jq is left, and the plan says so', async () => {
        // Given - the server carried for Claude Code, then the machine losing jq
        const machine = dev(served(false), ['claude']);
        await carried(machine, documents);
        machine.held.delete('jq');

        // When - the file drops the plugin and the key takes it back
        const plan = await prepared(machine, { plugins: '["@fleet/claude"]' }, ['@fleet/lore']);
        const failed = await plan?.carry?.(context, noRoot);

        // Then - the plan says the entry stays, and it does
        expect([
            plan?.removes.map((one) => one.steps.map((step) => step.does())),
            failed?.[1],
            jsonAt(machine, '.claude.json', 'mcpServers', 'lore'),
        ]).toStrictEqual([
            [
                [
                    '@fleet/lore: the machine has no `jq`, which takes back the MCP server lore from ~/.claude.json: its entry stays until a plugin that provides `jq` brings it',
                ],
            ],
            undefined,
            claudeEntry,
        ]);
    });
});
