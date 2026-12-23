import { settled } from '@spwn/test/double';
import { chmodSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';

import { roots } from '../__setup__/shell.ts';
import { claudes, codexs, commit, geminis, lair, mark, shared } from './__setup__/older.ts';

const later = 'fedcba9876543210fedcba9876543210fedcba98';

const back = (command: string): string =>
    `@fleet/lore: take back the skill lore of ${command} from ~/.${command}/skills/lore, where Spwn placed it, unless a file there changed`;
const linked = (command: string): string =>
    `@fleet/lore: ~/.${command}/skills/lore stays, since another agent reads it through a link: ${command} may list the skill lore twice`;
const unsure = (command: string): string =>
    `@fleet/lore: ~/.${command}/skills/lore stays, since it changed or Spwn cannot tell that it did not: ${command} may list the skill lore twice`;

type Lair = ReturnType<typeof lair>;

// invariant: the copy of a skill an older Spwn placed is removed only while the new one stands and holds the very same
// files, and never when both, or it and the copy another agent reads, are one place on the disk.
describe('older', () => {
    afterEach(settled);

    afterAll(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    test('copies that are exactly what Spwn placed go, the new one stays', async () => {
        // Given - the same copy in the shared folder and in the one of each agent
        const home = lair();
        for (const place of [shared, codexs, geminis, claudes]) {
            home.copy(place);
        }

        // When - the plugin is planned and its steps run, then planned again
        const plan = await home.plan();
        const exits = plan.run();
        const again = await home.plan();

        // Then - the two older ones go, and nothing more is planned nor said
        expect([plan.does, plan.says, exits]).toStrictEqual([
            [back('codex'), back('gemini')],
            [],
            [0, 0],
        ]);
        expect([shared, codexs, geminis, claudes].map(home.stands)).toStrictEqual([
            true,
            false,
            false,
            true,
        ]);
        expect([again.does, again.says]).toStrictEqual([[], []]);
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
            [linked('codex')],
        ],
        [
            'the folder of Gemini CLI is the one of Claude Code',
            [shared, claudes],
            ['../.claude/skills', '.gemini/skills'],
            [linked('gemini')],
        ],
        [
            'the folder of Claude Code is the one of Codex',
            [shared, codexs],
            ['../.codex/skills', '.claude/skills'],
            [linked('codex')],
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
            [linked('gemini')],
        ],
        [
            'Claude Code reads the one of Codex by another name',
            [shared, codexs, claudes],
            ['../../.codex/skills/lore', '.claude/skills/mine'],
            [linked('codex')],
        ],
        [
            'Claude Code reads a file of the one of Codex',
            [shared, codexs, claudes],
            ['../../../.codex/skills/lore/SKILL.md', '.claude/skills/mine/SKILL.md'],
            [linked('codex')],
        ],
        [
            'the folder of Codex is the one of Gemini CLI',
            [shared, geminis],
            ['../.gemini/skills', '.codex/skills'],
            [linked('codex'), linked('gemini')],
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

    // value: what a person did to a copy, by its path in the home, and how the plan reads it.
    const edits: readonly [string, (home: Lair) => void][] = [
        [
            'a file was edited',
            (home) => {
                writeFileSync(home.at(`${codexs}/SKILL.md`), 'mine\n');
            },
        ],
        [
            'a file was added',
            (home) => {
                writeFileSync(home.at(`${codexs}/notes.md`), 'mine\n');
            },
        ],
        [
            'an empty folder was added',
            (home) => {
                mkdirSync(home.at(`${codexs}/notes`));
            },
        ],
        [
            'a file was removed',
            (home) => {
                rmSync(home.at(`${codexs}/scripts/run.sh`));
            },
        ],
        [
            'a file no longer runs',
            (home) => {
                chmodSync(home.at(`${codexs}/scripts/run.sh`), 0o644);
            },
        ],
        [
            'a link was turned elsewhere',
            (home) => {
                rmSync(home.at(`${codexs}/run`));
                symlinkSync('SKILL.md', home.at(`${codexs}/run`));
            },
        ],
        [
            'its mark names another commit',
            (home) => {
                writeFileSync(home.at(`${codexs}/.spwn-skill`), mark(undefined, later));
            },
        ],
        [
            'the new one was edited',
            (home) => {
                writeFileSync(home.at(`${shared}/SKILL.md`), 'mine\n');
            },
        ],
    ];

    test.each(edits)(
        'an older copy stays, and the plan says where, when %s',
        async (_what, edit) => {
            // Given - the two copies, and what the person did
            const home = lair();
            home.copy(shared);
            home.copy(codexs);
            edit(home);

            // When - the plugin is planned and whatever it plans runs
            const plan = await home.plan(['codex']);
            plan.run();

            // Then - one line says where it is, and nothing of it is removed
            expect([plan.does, plan.says]).toStrictEqual([[], [unsure('codex')]]);
            expect(home.holds(codexs)).toBe(true);
        },
    );

    // invariant: what the plan read may have changed when its step runs, so the step tells all of it again: the new copy
    // stands, of this plugin, and the older one is still its twin and nobody else's.
    test.each<[string, (home: Lair) => void]>([
        [
            'the new copy is gone',
            (home) => {
                rmSync(home.at(shared), { recursive: true });
            },
        ],
        [
            'the new copy holds no skill',
            (home) => {
                rmSync(home.at(`${shared}/SKILL.md`));
                rmSync(home.at(`${codexs}/SKILL.md`));
            },
        ],
        [
            'the new copy has no mark',
            (home) => {
                rmSync(home.at(`${shared}/.spwn-skill`));
            },
        ],
        [
            'the new copy is of another plugin',
            (home) => {
                writeFileSync(home.at(`${shared}/.spwn-skill`), mark('@fleet/twin'));
            },
        ],
        [
            'the older copy was edited',
            (home) => {
                writeFileSync(home.at(`${codexs}/notes.md`), 'mine\n');
            },
        ],
        [
            'the older copy is now read by Claude Code',
            (home) => {
                home.link('../../.codex/skills/lore', claudes);
            },
        ],
        [
            'the new copy is now a link to the older one',
            (home) => {
                rmSync(home.at(shared), { recursive: true });
                home.link('../../.codex/skills/lore', shared);
            },
        ],
    ])('the step removes nothing when, since the plan, %s', async (_what, change) => {
        // Given - a plan that takes the older copy back, then a change
        const home = lair();
        home.copy(shared);
        home.copy(codexs);
        const plan = await home.plan(['codex']);
        change(home);

        // When - its step runs
        const exits = plan.run();

        // Then - it ends well, and the older copy is there
        expect([plan.does, exits]).toStrictEqual([[back('codex')], [0]]);
        expect(home.stands(`${codexs}/scripts/run.sh`)).toBe(true);
    });

    test('a plugin that does not hold the name plans nothing of its older copy', async () => {
        // Given - the two copies of this plugin, and another plugin that holds the name over the file
        const home = lair();
        home.copy(shared);
        home.copy(codexs);

        // When - this plugin is planned
        const plan = await home.plan(['codex'], {
            servers: new Map(),
            skills: new Map([['lore', '@fleet/first']]),
        });

        // Then - it only says who holds the skill
        expect(plan.does).toStrictEqual([]);
        expect(plan.says.filter((one) => one.includes('.codex'))).toStrictEqual([]);
        expect(home.holds(codexs)).toBe(true);
    });

    test('an older copy that stays does not make each later step a change of the plugin', async () => {
        // Given - an older copy of an earlier sum beside the new one, and Claude Code with none
        const home = lair();
        home.copy(shared);
        home.copy(codexs, mark(undefined, later).replaceAll('a'.repeat(64), 'c'.repeat(64)));

        // When - the plugin is planned
        const plan = await home.plan(['codex', 'claude']);

        // Then - its placing for Claude Code asks for no word, at the commit that was given
        expect(plan.acts.map((one) => one.changed)).toStrictEqual([undefined]);
        expect(plan.does[0]).toContain(
            `for claude in ~/${claudes}, from someone/lore skills/lore at ${commit}`,
        );
    });
});
