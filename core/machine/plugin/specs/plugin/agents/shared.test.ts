import { settled } from '@spwn/test/double';

import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import {
    carried,
    commit,
    context,
    dev,
    jsonAt,
    later,
    mcp,
    noRoot,
    npx,
    prepared,
    skill,
    skilled,
    sumOf,
    writing,
} from './__setup__/agented.ts';
import type { Dev } from './__setup__/agented.ts';

// value: a plugin of the skill and the MCP server `lore`, both as `@fleet/lore` gives them.
const lore = `${skilled(commit)}${mcp({ lore: npx('lore-mcp@1.2.3') })}`;

const all = { plugins: '["@fleet/claude","@fleet/codex","@fleet/lore","@fleet/pack"]' };

// value: the steps and the notes a plan of the file given leaves, each by its words.
async function planned(
    machine: Dev,
    documents: Readonly<Record<string, string>>,
): Promise<readonly [steps: readonly string[], notes: readonly string[]]> {
    const plan = await prepared(machine, documents);
    return [
        (plan?.steps ?? []).map((step) => step.does()).filter((one) => one.startsWith('@fleet/')),
        (plan?.notes ?? []).filter((one) => one.startsWith('@fleet/pack:')),
    ];
}

describe('shared', () => {
    afterEach(settled);

    // invariant: a skill or an MCP server two plugins of one plan give under one name is held by the first of them in
    // the plan's order, whatever the other names it from: the other places nothing of it and the plan says so, so the
    // plan settles after one carry and the night finds nothing to refuse.
    test.each([
        ['the same skill and the same server', lore],
        [
            'another skill and another server under the same names',
            `kind: plugin\nsummary: 'Pack.'\nskills:\n${skill('lore', later).replace('someone/lore', 'other/lore')}${mcp({ lore: npx('other-mcp@2.0.0') })}`,
        ],
    ])('two plugins giving %s place it once, then plan nothing', async (_what, pack) => {
        // Given - @fleet/lore and @fleet/pack, both giving the skill and the server `lore`, for Claude Code and Codex
        const machine = dev(lore);
        machine.library.set('@fleet/pack', pack);

        // When - planned, carried on the day's word, planned again, then carried at night
        const first = await planned(machine, all);
        const day = await carried(machine, all, given(context));
        const again = await planned(machine, all);
        const start = machine.ran.length;
        const night = await carried(machine, all);

        // Then - @fleet/lore places both once for each agent, @fleet/pack places nothing and says why; nothing after
        expect([
            first,
            day,
            again[0],
            night,
            machine.ran.slice(start).filter(writing),
            machine.homeFiles.get('.claude/skills/lore/.spwn-skill'),
            jsonAt(machine, '.claude/spwn-mcp.json', 'lore', 'plugin'),
            machine.homeFiles.get('.codex/config.toml')?.includes('# spwn plugin @fleet/lore '),
        ]).toStrictEqual([
            [
                [
                    `@fleet/lore: place the skill lore for claude in ~/.claude/skills/lore, from someone/lore skills/lore at ${commit}`,
                    `@fleet/lore: place the skill lore for codex in ~/.codex/skills/lore, from someone/lore skills/lore at ${commit}`,
                    '@fleet/lore: write the MCP server lore into ~/.claude.json for claude, by its key alone',
                    "@fleet/lore: write the MCP server lore into ~/.codex/config.toml for codex, between Spwn's markers",
                ],
                [
                    '@fleet/pack: the skill lore is given by @fleet/lore, so @fleet/pack does not place it',
                    '@fleet/pack: the MCP server lore is given by @fleet/lore, so @fleet/pack does not place it',
                ],
            ],
            undefined,
            [],
            undefined,
            [],
            `https://github.com/someone/lore.git skills/lore ${commit} @fleet/lore ${sumOf(lore)}\n`,
            '@fleet/lore',
            true,
        ]);
    });

    // invariant: a plugin handed back takes back only what names it: the skill and the server another plugin placed
    // under the same names stay, in every agent.
    test('a plugin handed back leaves what another plugin placed under the same names', async () => {
        // Given - both plugins carried, @fleet/lore holding the skill and the server
        const machine = dev(lore);
        machine.library.set('@fleet/pack', lore);
        await carried(machine, all, given(context));
        const claude = machine.homeFiles.get('.claude.json');
        const codex = machine.homeFiles.get('.codex/config.toml');

        // When - the file drops @fleet/pack and the key takes it back
        const plan = await prepared(
            machine,
            { plugins: '["@fleet/claude","@fleet/codex","@fleet/lore"]' },
            ['@fleet/pack'],
        );
        await plan?.carry?.(context, noRoot);

        // Then - nothing is taken back, and @fleet/lore's skill and server are where they were
        expect([
            plan?.removes.flatMap((one) => one.steps.map((step) => step.does())),
            machine.homeFiles.has('.claude/skills/lore/.spwn-skill'),
            machine.homeFiles.has('.codex/skills/lore/.spwn-skill'),
            machine.homeFiles.get('.claude.json'),
            machine.homeFiles.get('.codex/config.toml'),
        ]).toStrictEqual([[], true, true, claude, codex]);
    });
});
