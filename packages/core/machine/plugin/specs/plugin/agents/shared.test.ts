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
    mcp,
    noRoot,
    npx,
    packOf,
    prepared,
    preparedKey,
    skill,
    skilled,
    sourceOf,
    sumOf,
    writing,
} from '../../../__tests__/plugin/agented.ts';
import type { Dev } from '../../../__tests__/plugin/agented.ts';

// value: a plugin of the skill and the MCP server `lore`, both as `@fleet/lore` gives them.
const lore = `${skilled(commit)}${mcp({ lore: npx('lore-mcp@1.2.3') })}`;

// value: a plugin that gives the skill and the MCP server `lore` as @fleet/lore does, from a file of its own.
const twin = lore.replace("summary: 'Lore.'", "summary: 'Twin.'");

// value: a plugin that gives a skill and an MCP server `lore` from another repository and another package.
const other = `kind: plugin\nsummary: 'Pack.'\nskills:\n${skill('lore', later).replace('someone/lore', 'other/lore')}${mcp({ lore: npx('other-mcp@2.0.0') })}`;

const all = { plugins: '["@fleet/claude","@fleet/codex","@fleet/lore","@fleet/pack"]' };

// value: a file of @fleet/lore under `plugins:` and the pack `kit`, which holds @fleet/pack.
const withLore = { packs: '["kit"]', plugins: '["@fleet/claude","@fleet/codex","@fleet/lore"]' };

// value: the notices @fleet/pack leaves when @fleet/lore holds the skill and the server `lore`.
const notices = [
    '@fleet/pack: the skill lore is given by @fleet/lore, so @fleet/pack does not place it',
    '@fleet/pack: the MCP server lore is given by @fleet/lore, so @fleet/pack does not place it',
];

// value: the steps of the plugins of the keys `plugins` and `packs` of a file, each key by its words, and what both
// keys tell of @fleet/pack.
async function stepsOf(
    machine: Dev,
    file: Readonly<Record<string, string>>,
): Promise<readonly (readonly string[])[]> {
    const plugins = await preparedKey(machine, 'plugins', file);
    const packs = await preparedKey(machine, 'packs', file);
    const fleet = (plan: typeof plugins): readonly string[] =>
        (plan?.steps ?? []).map((step) => step.does()).filter((one) => one.startsWith('@fleet/'));
    return [
        fleet(plugins),
        fleet(packs),
        [...(plugins?.notices ?? []), ...(packs?.notices ?? [])].filter((one) =>
            one.startsWith('@fleet/pack:'),
        ),
    ];
}

// value: what failed in each key of a file carried in the file's order, `plugins` then `packs`, each planned just
// before it runs.
async function applied(
    machine: Dev,
    file: Readonly<Record<string, string>>,
    worded: typeof context,
): Promise<readonly (Error | undefined)[]> {
    const failed: (Error | undefined)[] = [];
    for (const key of ['plugins', 'packs']) {
        const plan = await preparedKey(machine, key, file);
        const [, error] = (await plan?.carry?.(worded, noRoot)) ?? [[], undefined];
        failed.push(error);
    }
    return failed;
}

// value: a machine of @fleet/lore whose agents a manager installed, so each key finds them by their records, whichever
// key lists them; with @fleet/pack as given and the pack `kit` of it.
function recorded(pack: string): Dev {
    const machine = dev(lore);
    machine.library.set('@fleet/pack', pack);
    machine.packs.set('kit', packOf(['@fleet/pack']));
    for (const one of ['claude', 'codex']) {
        machine.shelf.lay(
            `@fleet/${one} on dev`,
            `{"kind":"install","machine":"dev","plugin":"@fleet/${one}","way":"apt","names":["${one}"],"added":["${one}"],"source":"${sourceOf(agent(one))}"}`,
        );
    }
    return machine;
}

// value: the steps and the notices a plan of the file given leaves, each by its words.
async function planned(
    machine: Dev,
    documents: Readonly<Record<string, string>>,
): Promise<readonly [steps: readonly string[], notices: readonly string[]]> {
    const plan = await prepared(machine, documents);
    return [
        (plan?.steps ?? []).map((step) => step.does()).filter((one) => one.startsWith('@fleet/')),
        (plan?.notices ?? []).filter((one) => one.startsWith('@fleet/pack:')),
    ];
}

describe('shared', () => {
    afterEach(settled);

    // invariant: a skill or an MCP server two plugins of one plan give under one name is held by the first of them in
    // the plan's order, whatever the other names it from: the other places nothing of it and the plan says so, so the
    // plan settles after one carry and the night finds nothing to refuse.
    test.each([
        ['the same skill and the same server', lore],
        ['another skill and another server under the same names', other],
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
                    `@fleet/lore: place the skill lore for codex in ~/.agents/skills/lore, from someone/lore skills/lore at ${commit}`,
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
            machine.homeFiles.has('.agents/skills/lore/.spwn-skill'),
            machine.homeFiles.get('.claude.json'),
            machine.homeFiles.get('.codex/config.toml'),
        ]).toStrictEqual([[], true, true, claude, codex]);
    });

    // invariant: each take-back step proves, when it runs, that the item still names the plugin it is taken back for:
    // a plugin dropped from the file in the apply that adds another giving the same names leaves the new one's skill,
    // JSON entry, ledger entry and TOML block, which its install wrote first, and the next plan has no step.
    test('a plugin dropped for another giving the same names in one apply leaves the other its items', async () => {
        // Given - @fleet/lore carried, then the file drops it and lists @fleet/pack, which gives the same names
        const machine = dev(lore);
        await carried(
            machine,
            { plugins: '["@fleet/claude","@fleet/codex","@fleet/lore"]' },
            given(context),
        );
        machine.library.set('@fleet/pack', twin);
        const now = { plugins: '["@fleet/claude","@fleet/codex","@fleet/pack"]' };

        // When - the one apply installs @fleet/pack and takes @fleet/lore back, then the file is planned again
        const plan = await prepared(machine, now, ['@fleet/lore']);
        const [, failed] = (await plan?.carry?.(given(context), noRoot)) ?? [[], undefined];
        const again = await planned(machine, now);
        const mark = `https://github.com/someone/lore.git skills/lore ${commit} @fleet/pack ${sumOf(twin)}\n`;

        // Then - the take-back was planned, and @fleet/pack's items are all there with its mark; nothing after
        expect([
            plan?.removes.map((one) => one.item),
            failed,
            machine.homeFiles.get('.claude/skills/lore/.spwn-skill'),
            machine.homeFiles.get('.agents/skills/lore/.spwn-skill'),
            jsonAt(machine, '.claude.json', 'mcpServers', 'lore'),
            jsonAt(machine, '.claude/spwn-mcp.json', 'lore', 'plugin'),
            machine.homeFiles.get('.codex/config.toml')?.includes('# spwn plugin @fleet/pack '),
            machine.homeFiles.get('.codex/config.toml')?.includes('# spwn plugin @fleet/lore '),
            again[0],
        ]).toStrictEqual([
            ['@fleet/lore'],
            undefined,
            mark,
            mark,
            claudeEntry,
            '@fleet/pack',
            true,
            false,
            [],
        ]);
    });

    // invariant: one holder over the whole file: a plugin under `plugins:` and a pack whose plugin gives the same names
    // are held in the file's carry order, so the key `packs` tells of the plugin under `plugins:` gives them and plans no
    // step; the first apply places once, and the next plan of both keys is empty, never a change of the plugin.
    test.each([
        ['the same skill and the same server', twin],
        ['another skill and another server under the same names', other],
    ])('a plugin and a pack giving %s place it once over the file', async (_what, pack) => {
        // Given - @fleet/lore under `plugins:`, and the pack `kit` of @fleet/pack giving the same names
        const machine = dev(lore);
        machine.library.set('@fleet/pack', pack);
        machine.packs.set('kit', packOf(['@fleet/pack']));
        // When - planned, applied on the day's word, planned again, then applied at night
        const first = await stepsOf(machine, withLore);
        const day = await applied(machine, withLore, given(context));
        const again = await stepsOf(machine, withLore);
        const start = machine.ran.length;
        const night = await applied(machine, withLore, context);

        // Then - @fleet/lore places once, the key `packs` only tells it; then no step and no write in either key
        expect([
            first[0],
            first.slice(1),
            day,
            again,
            night,
            machine.ran.slice(start).filter(writing),
            machine.homeFiles.get('.claude/skills/lore/.spwn-skill'),
            jsonAt(machine, '.claude/spwn-mcp.json', 'lore', 'plugin'),
        ]).toStrictEqual([
            [
                `@fleet/lore: place the skill lore for claude in ~/.claude/skills/lore, from someone/lore skills/lore at ${commit}`,
                `@fleet/lore: place the skill lore for codex in ~/.agents/skills/lore, from someone/lore skills/lore at ${commit}`,
                '@fleet/lore: write the MCP server lore into ~/.claude.json for claude, by its key alone',
                "@fleet/lore: write the MCP server lore into ~/.codex/config.toml for codex, between Spwn's markers",
            ],
            [[], notices],
            [undefined, undefined],
            [[], [], notices],
            [undefined, undefined],
            [],
            `https://github.com/someone/lore.git skills/lore ${commit} @fleet/lore ${sumOf(lore)}\n`,
            '@fleet/lore',
        ]);
    });

    // invariant: a take-back in the key `plugins` runs before the key `packs` writes, and both are planned first: the
    // pack's plugin that becomes the holder when the file drops the plugin under `plugins:` writes over the entry the
    // take-back removed meanwhile, since an absent entry is nobody's; the apply fails nothing and settles.
    test.each([
        [
            'the same skill and the same server',
            twin,
            `https://github.com/someone/lore.git skills/lore ${commit}`,
            'lore-mcp@1.2.3',
        ],
        [
            'another skill and another server under the same names',
            other,
            `https://github.com/other/lore.git skills/lore ${later}`,
            'other-mcp@2.0.0',
        ],
    ])(
        'a plugin dropped while a pack gives %s hands it over across the keys',
        async (_what, pack, from, pkg) => {
            // Given - @fleet/lore under `plugins:` and the pack `kit` of @fleet/pack, both carried, lore holding
            const machine = recorded(pack);
            await applied(machine, withLore, given(context));
            const now = { packs: '["kit"]', plugins: '["@fleet/claude","@fleet/codex"]' };

            // When - both keys are planned before either runs, then carried in order on the day's word
            const plugins = await preparedKey(machine, 'plugins', now, ['@fleet/lore']);
            const packs = await preparedKey(machine, 'packs', now);
            const [, first] = (await plugins?.carry?.(given(context), noRoot)) ?? [[], undefined];
            const [, then] = (await packs?.carry?.(given(context), noRoot)) ?? [[], undefined];
            const failed = [first, then];
            const again = await stepsOf(machine, now);
            const mark = `${from} @fleet/pack ${sumOf(pack)}\n`;

            // Then - nothing fails, and every item names @fleet/pack at its commit and its package; nothing after
            expect([
                failed,
                machine.homeFiles.get('.claude/skills/lore/.spwn-skill'),
                machine.homeFiles.get('.agents/skills/lore/.spwn-skill'),
                jsonAt(machine, '.claude.json', 'mcpServers', 'lore'),
                jsonAt(machine, '.claude/spwn-mcp.json', 'lore', 'plugin'),
                machine.homeFiles.get('.codex/config.toml')?.includes('# spwn plugin @fleet/pack '),
                machine.homeFiles.get('.codex/config.toml')?.includes('# spwn plugin @fleet/lore '),
                again.slice(0, 2),
            ]).toStrictEqual([
                [undefined, undefined],
                mark,
                mark,
                { args: ['-y', pkg], command: 'npx', type: 'stdio' },
                '@fleet/pack',
                true,
                false,
                [[], []],
            ]);
        },
    );

    // invariant: the holder owns the name: a plugin that becomes the holder while the former one stays in the file
    // writes over what the former placed, a change of what Spwn placed that runs on the day's word alone; the former only
    // tells of it, and the next plan of both keys has no step, so the machine never keeps what no manifest of the file pins.
    test.each([
        ['a pack', { packs: '["kit"]', plugins: '["@fleet/claude","@fleet/codex"]' }, withLore],
        [
            'one key',
            { packs: '[]', plugins: '["@fleet/claude","@fleet/codex","@fleet/pack"]' },
            {
                packs: '[]',
                plugins: '["@fleet/claude","@fleet/codex","@fleet/lore","@fleet/pack"]',
            },
        ],
    ])('a holder added before %s writes over its items', async (_what, alone, added) => {
        // Given - @fleet/pack carried alone, holding the skill and the server `lore`
        const machine = recorded(other);
        await applied(machine, alone, given(context));

        // When - @fleet/lore is added before it, planned, applied on the day's word, planned again, applied at night
        const first = await stepsOf(machine, added);
        const day = await applied(machine, added, given(context));
        const again = await stepsOf(machine, added);
        const start = machine.ran.length;
        const night = await applied(machine, added, context);
        const mark = `https://github.com/someone/lore.git skills/lore ${commit} @fleet/lore ${sumOf(lore)}\n`;

        // Then - @fleet/lore's four steps write over @fleet/pack's, which only tells; then no step and no write
        const over = ', over the one Spwn placed before';
        expect([
            first.slice(0, 2).flat(),
            first[2],
            day,
            again.slice(0, 2),
            night,
            machine.ran.slice(start).filter(writing),
            machine.homeFiles.get('.claude/skills/lore/.spwn-skill'),
            machine.homeFiles.get('.agents/skills/lore/.spwn-skill'),
            jsonAt(machine, '.claude.json', 'mcpServers', 'lore'),
            jsonAt(machine, '.claude/spwn-mcp.json', 'lore', 'plugin'),
            machine.homeFiles.get('.codex/config.toml')?.includes('# spwn plugin @fleet/lore '),
            machine.homeFiles.get('.codex/config.toml')?.includes('# spwn plugin @fleet/pack '),
        ]).toStrictEqual([
            [
                `@fleet/lore: place the skill lore for claude in ~/.claude/skills/lore, from someone/lore skills/lore at ${commit}${over}`,
                `@fleet/lore: place the skill lore for codex in ~/.agents/skills/lore, from someone/lore skills/lore at ${commit}${over}`,
                `@fleet/lore: write the MCP server lore into ~/.claude.json for claude, by its key alone${over}`,
                `@fleet/lore: write the MCP server lore into ~/.codex/config.toml for codex, between Spwn's markers${over}`,
            ],
            notices,
            [undefined, undefined],
            [[], []],
            [undefined, undefined],
            [],
            mark,
            mark,
            claudeEntry,
            '@fleet/lore',
            true,
            false,
        ]);
    });
});
