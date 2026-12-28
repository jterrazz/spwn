import { settled } from '@spwn/test/double';
import { chmodSync, mkdirSync, rmSync } from 'node:fs';

import {
    back,
    claudes,
    codexs,
    doubted,
    geminis,
    lair,
    linked,
    shared,
} from '../../../__tests__/plugin/agents/older.ts';
import type { Lair } from '../../../__tests__/plugin/agents/older.ts';
import { roots } from '../../../__tests__/plugin/shell.ts';

// invariant: an older copy stays while a path of a folder of skills Spwn knows, or one level inside an entry of it, ends
// there or cannot be followed, and the plan names that path.
describe('reached', () => {
    afterEach(settled);

    afterAll(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    // value: a link of the person's, by what they made: the copies there first, the link, and the lines of the plan.
    const links: readonly [
        string,
        readonly string[],
        readonly [string, string],
        readonly string[],
    ][] = [
        [
            'the folder of Codex is the shared one',
            [shared],
            ['../.agents/skills', '.codex/skills'],
            [],
        ],
        [
            'the folder of Gemini CLI is the shared one',
            [shared],
            ['../.agents/skills', '.gemini/skills'],
            [],
        ],
        [
            'the shared folder is the one of Codex',
            [codexs],
            ['../.codex/skills', '.agents/skills'],
            [],
        ],
        [
            'the shared folder is the one of Gemini CLI',
            [geminis],
            ['../.gemini/skills', '.agents/skills'],
            [],
        ],
        [
            'the shared skill is the one of Codex',
            [codexs],
            ['../../.codex/skills/lore', shared],
            [],
        ],
        [
            'the shared skill is the one of Gemini CLI',
            [geminis],
            ['../../.gemini/skills/lore', shared],
            [],
        ],
        [
            'the skill of Codex is the shared one',
            [shared],
            ['../../.agents/skills/lore', codexs],
            [],
        ],
        [
            'the folder of Codex is the one of Claude Code',
            [shared, claudes],
            ['../.claude/skills', '.codex/skills'],
            [linked('codex', '.claude/skills')],
        ],
        [
            'the folder of Gemini CLI is the one of Claude Code',
            [shared, claudes],
            ['../.claude/skills', '.gemini/skills'],
            [linked('gemini', '.claude/skills')],
        ],
        [
            'the folder of Claude Code is the one of Codex',
            [shared, codexs],
            ['../.codex/skills', '.claude/skills'],
            [linked('codex', '.claude/skills')],
        ],
        [
            'the skill of Codex is the one of Claude Code',
            [shared, claudes],
            ['../../.claude/skills/lore', codexs],
            [],
        ],
        [
            'the skill of Claude Code is the one of Gemini CLI',
            [shared, geminis],
            ['../../.gemini/skills/lore', claudes],
            [linked('gemini', '.claude/skills/lore')],
        ],
        [
            'Claude Code reads the one of Codex by another name',
            [shared, codexs, claudes],
            ['../../.codex/skills/lore', '.claude/skills/mine'],
            [linked('codex', '.claude/skills/mine')],
        ],
        [
            'Claude Code reads a file of the one of Codex',
            [shared, codexs, claudes],
            ['../../../.codex/skills/lore/SKILL.md', '.claude/skills/mine/SKILL.md'],
            [linked('codex', '.claude/skills/mine/SKILL.md')],
        ],
        [
            'a link beside the one of Codex ends there',
            [shared, codexs],
            ['lore', '.codex/skills/mine'],
            [linked('codex', '.codex/skills/mine')],
        ],
        [
            'OpenCode reads the one of Codex',
            [shared, codexs],
            ['../../../.codex/skills/lore', '.config/opencode/skills/lore'],
            [linked('codex', '.config/opencode/skills/lore')],
        ],
        [
            'Claude Code reads a folder that holds it',
            [shared, codexs],
            ['../../.codex', '.claude/skills/all'],
            [linked('codex', '.claude/skills/all')],
        ],
        [
            'the folder of Codex is the one of Gemini CLI',
            [shared, geminis],
            ['../.gemini/skills', '.codex/skills'],
            [linked('codex', '.gemini/skills'), linked('gemini', '.codex/skills')],
        ],
    ];

    test.each(links)('nothing goes when %s', async (_what, copies, [target, path], lines) => {
        // Given - the copies, and the link of the person's
        const home = lair();
        for (const one of copies) {
            home.copy(one);
        }
        home.link(target, path);

        // When - the plugin is planned and whatever it plans runs
        const plan = await home.plan();
        plan.run();

        // Then - no copy is planned away, each one still reads, by the link too
        expect([plan.does.filter((one) => one.includes('take back')), plan.says]).toStrictEqual([
            [],
            [...lines],
        ]);
        expect([...copies, shared].filter((one) => !home.holds(one))).toStrictEqual([]);
        expect(home.stands(path)).toBe(true);
    });

    test('nothing goes when a folder Claude Code reads through a link holds a link to the one of Codex', async () => {
        // Given - the two copies, and a folder of the person's elsewhere that links the older one
        const home = lair();
        home.copy(shared);
        home.copy(codexs);
        home.link('../../.codex/skills/lore', 'dot/pack/lore');
        home.link('../../dot/pack', '.claude/skills/pack');

        // When - the plugin is planned and whatever it plans runs
        const plan = await home.plan();
        plan.run();

        // Then - the plan says which link keeps it, and that link still reads
        expect(plan.says).toStrictEqual([linked('codex', '.claude/skills/pack/lore')]);
        expect(home.holds('dot/pack/lore')).toBe(true);
    });

    // value: a path Spwn cannot follow or list, by how it is made, and as the plan names it.
    test.each<[string, (home: Lair) => string, string]>([
        [
            'a folder in the folder of Claude Code',
            (home) => {
                mkdirSync(home.at('.claude/skills/shut'), { recursive: true });
                return '.claude/skills/shut';
            },
            '.claude/skills/shut',
        ],
        [
            'the folder of Claude Code',
            (home) => {
                mkdirSync(home.at('.claude/skills'), { recursive: true });
                return '.claude/skills';
            },
            '.claude/skills',
        ],
        [
            'the folder above the one of OpenCode',
            (home) => {
                mkdirSync(home.at('.config/opencode/skills'), { recursive: true });
                return '.config/opencode';
            },
            '.config/opencode',
        ],
        [
            'the folder of the programs that keep theirs there',
            (home) => {
                mkdirSync(home.at('.config'));
                return '.config';
            },
            '.config',
        ],
        [
            'where a link one level inside leads',
            (home) => {
                mkdirSync(home.at('shut'));
                home.link('../../../shut', '.claude/skills/mine/deep');
                return 'shut';
            },
            '.claude/skills/mine/deep',
        ],
        [
            'where a link leads',
            (home) => {
                mkdirSync(home.at('shut/deep'), { recursive: true });
                home.link('../../shut/deep', '.claude/skills/mine');
                return 'shut';
            },
            '.claude/skills/mine',
        ],
    ])(
        'an older copy stays when %s cannot be read, and the plan says so',
        async (_what, make, by) => {
            // Given - the two copies, and a folder closed to the person
            const home = lair();
            home.copy(shared);
            home.copy(codexs);
            const shut = home.at(make(home));
            chmodSync(shut, 0o000);

            // When - the plugin is planned
            const plan = await home.plan(['codex']);
            chmodSync(shut, 0o755);

            // Then - it names what it could not read, and calls it no link to the copy
            expect([plan.does, plan.says]).toStrictEqual([[], [doubted(by)]]);
        },
    );

    test('a link whose end is gone keeps the older copy only when its way goes through it', async () => {
        // Given - the two copies, and a link whose end is gone with the folder it was in, as a removed program leaves
        const home = lair();
        home.copy(shared);
        home.copy(codexs);
        home.link('../../gone/deeper/lore', '.claude/skills/dead');
        home.link('/gone/deeper/lore', '.claude/skills/far');

        // When - the plugin is planned, then again once a link reaches a place that is gone in the copy, by another link
        const free = await home.plan(['codex']);
        home.link('../hop/gone/end', '.claude/skills/last');
        home.link(`../${codexs}/none`, '.claude/hop');
        const kept = await home.plan(['codex']);

        // Then - the dead ones keep nothing, and the last is said to lead to the copy
        expect([free.does, free.says]).toStrictEqual([[back('codex')], []]);
        expect([kept.does, kept.says]).toStrictEqual([
            [],
            [linked('codex', '.claude/skills/last')],
        ]);
    });

    test('a link that turns in a circle is a doubt', async () => {
        // Given - the two copies, and two links that name each other
        const home = lair();
        home.copy(shared);
        home.copy(codexs);
        home.link('two', '.claude/skills/one');
        home.link('one', '.claude/skills/two');

        // When - the plugin is planned
        const plan = await home.plan(['codex']);

        // Then - it is said, and nothing goes
        expect([plan.does, plan.says]).toStrictEqual([[], [doubted('.claude/skills/one')]]);
    });

    test('a link that leads nowhere, or to another skill, keeps no older copy', async () => {
        // Given - the two copies, beside a dead link and one to the new copy
        const home = lair();
        home.copy(shared);
        home.copy(codexs);
        home.link('../gone', '.claude/skills/dead');
        home.link('../../.agents/skills/lore', claudes);

        // When - the plugin is planned and its step runs
        const plan = await home.plan(['codex']);
        const exits = plan.run();

        // Then - the older copy goes
        expect([plan.does, plan.says, exits]).toStrictEqual([[back('codex')], [], [0]]);
        expect([codexs, claudes].map(home.holds)).toStrictEqual([false, true]);
    });

    // invariant: a link to a name not there yet still ends in the older copy, for a program may write there by it.
    test.each<[string, (home: Lair) => string]>([
        ['one of its own words', () => '../../.codex/skills/lore/gone'],
        ['one of a whole path', (home) => home.at('.codex/skills/lore/gone')],
        [
            'one that leads to another',
            (home) => {
                home.link('../.codex/skills/lore/gone', 'hops/1');
                return '../../hops/1';
            },
        ],
    ])('a dead link that ends in the older copy keeps it, %s', async (_what, target) => {
        // Given - the two copies, and a dead link that ends in the older one
        const home = lair();
        home.copy(shared);
        home.copy(codexs);
        home.link(target(home), '.claude/skills/dead');

        // When - the plugin is planned
        const plan = await home.plan(['codex']);

        // Then - the plan names that link, and takes nothing back
        expect([plan.does, plan.says]).toStrictEqual([
            [],
            [linked('codex', '.claude/skills/dead')],
        ]);
    });

    test.each([
        [40, [back('codex')], []],
        [41, [], [doubted('.claude/skills/far')]],
    ])('a dead link is followed through 40 links and no more: %d', async (many, does, says) => {
        // Given - the two copies, and that many links in a row, the last to nowhere
        const home = lair();
        home.copy(shared);
        home.copy(codexs);
        home.link('../../hops/2', '.claude/skills/far');
        for (let hop = 2; hop <= many; hop += 1) {
            home.link(hop === many ? '../gone' : String(hop + 1), `hops/${String(hop)}`);
        }

        // When - the plugin is planned
        const plan = await home.plan(['codex']);

        // Then - the end is known through 40, and past them the older copy stays
        expect([plan.does, plan.says]).toStrictEqual([does, says]);
    });
});
