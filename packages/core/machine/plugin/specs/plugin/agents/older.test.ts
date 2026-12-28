import { settled } from '@spwn/test/double';
import { mountedAt, readingMounts } from '@spwn/test/mounted';
import { chmodSync, mkdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';

import {
    back,
    claudes,
    codexs,
    commit,
    geminis,
    lair,
    mark,
    shared,
    unsure,
} from '../../../__tests__/plugin/agents/older.ts';
import type { Lair } from '../../../__tests__/plugin/agents/older.ts';
import { roots } from '../../../__tests__/plugin/shell.ts';

const later = 'fedcba9876543210fedcba9876543210fedcba98';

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

    test('a copy the Finder wrote its file in is still what Spwn placed', async () => {
        // Given - the two copies, that file in the older one, then in the new one too
        const home = lair();
        home.copy(shared);
        home.copy(codexs);
        writeFileSync(home.at(`${codexs}/.DS_Store`), 'icons');
        writeFileSync(home.at(`${shared}/scripts/.DS_Store`), 'others');

        // When - the plugin is planned and its step runs
        const plan = await home.plan(['codex']);
        const exits = plan.run();

        // Then - the older one goes
        expect([plan.does, exits, home.stands(codexs)]).toStrictEqual([
            [back('codex')],
            [0],
            false,
        ]);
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
            'the copy is a link to a folder of the person',
            (home) => {
                mkdirSync(home.at('dot'));
                renameSync(home.at(codexs), home.at('dot/lore'));
                home.link('../../dot/lore', codexs);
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
            'both copies are of another plugin',
            (home) => {
                writeFileSync(home.at(`${shared}/.spwn-skill`), mark('@fleet/twin'));
                writeFileSync(home.at(`${codexs}/.spwn-skill`), mark('@fleet/twin'));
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

    test('an older copy with something mounted in it stays, and its step fails', async () => {
        // Given - the two copies, and a list of mounts with one in the older
        const home = lair();
        home.copy(shared);
        home.copy(codexs);
        const list = home.at('mounts');
        writeFileSync(list, mountedAt(`${home.at(codexs)}/mnt`));

        // When - its step runs
        const plan = await home.plan(['codex']);
        const exits = plan.run((word) => readingMounts(word, list));

        // Then - it is refused, with every file there
        expect(exits).toStrictEqual([1]);
        expect(home.holds(codexs)).toBe(true);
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

    test('a skill of an older Spwn whose version cannot be had is said to stay, with no step at each update', async () => {
        // Given - a copy whose mark says that nothing can be told of it
        const home = lair();
        home.copy(shared, `${mark(undefined, later).trimEnd()} unknown\n`, false);

        // When - the plugin is planned, and its removal too
        const plan = await home.plan(['codex']);
        const removal = await home.removal();

        // Then - neither has a step, and neither says that the person changed it
        expect([plan.does, removal.does]).toStrictEqual([[], []]);
        expect(plan.says).toStrictEqual([
            `@fleet/lore: ~/${shared} stays, since the version Spwn placed there no longer exists, so Spwn cannot tell whether you changed it (to get the new one, delete that folder, then update again): the skill lore is not placed again for codex`,
        ]);
        expect(removal.says.join('\n')).toContain('Spwn kept no record of what it placed there');
    });
});
