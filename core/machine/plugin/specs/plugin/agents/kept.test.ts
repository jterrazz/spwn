import { settled } from '@spwn/test/double';
import { chmodSync, renameSync, rmSync, writeFileSync } from 'node:fs';

import { roots } from '../__setup__/shell.ts';
import { bare, claudes, lair, mark, shared } from './__setup__/older.ts';
import type { Lair } from './__setup__/older.ts';

const later = 'fedcba9876543210fedcba9876543210fedcba98';

// invariant: Spwn takes back only what it placed, identical: a skill a person changed stays, and the plan names it.
describe('kept', () => {
    afterEach(settled);

    afterAll(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    // value: each folder a skill is placed in, with who reads it there, and each way its plugin gives it no more.
    const places = [
        [claudes, 'claude'],
        [shared, 'codex'],
    ] as const;
    const ways: readonly [string, (home: Lair, command: string) => ReturnType<Lair['removal']>][] =
        [
            ['the plugin is removed', async (home) => await home.removal()],
            [
                'its file drops the skill',
                async (home, command) => await home.plan([command], undefined, bare),
            ],
        ];
    const cases = places.flatMap(([place, command]) =>
        ways.map(([what, plan]) => [place, what, command, plan] as const),
    );

    // value: each change a person can make to a skill Spwn placed.
    const edits: readonly [string, (home: Lair, place: string) => void][] = [
        [
            'a file changed',
            (home, place) => {
                writeFileSync(home.at(`${place}/SKILL.md`), 'mine\n');
            },
        ],
        [
            'a file added',
            (home, place) => {
                writeFileSync(home.at(`${place}/notes.md`), 'mine\n');
            },
        ],
        [
            'a file taken out',
            (home, place) => {
                rmSync(home.at(`${place}/run`));
            },
        ],
        [
            'a file renamed',
            (home, place) => {
                renameSync(home.at(`${place}/run`), home.at(`${place}/go`));
            },
        ],
        [
            'a file made to run',
            (home, place) => {
                chmodSync(home.at(`${place}/SKILL.md`), 0o755);
            },
        ],
    ];

    test.each(cases)('the skill in %s goes as it was placed when %s', async (...given) => {
        // Given - the skill as Spwn placed it
        const [place, , command, plan] = given;
        const home = lair();
        home.copy(place);

        // When - its take-back is planned and runs
        const gone = await plan(home, command);
        const exits = gone.run();

        // Then - one step takes it, and nothing is said to stay
        expect([gone.says, exits, home.stands(place)]).toStrictEqual([[], [0], false]);
    });

    test.each(cases)(
        'an edited skill in %s stays, and the plan names it, when %s',
        async (...given) => {
            // Given - the skill, and each edit
            const [place, , command, plan] = given;
            const seen: unknown[] = [];
            for (const [what, edit] of edits) {
                const home = lair();
                home.copy(place);
                edit(home, place);

                // When - its take-back is planned and runs
                const gone = await plan(home, command);
                seen.push([what, gone.says, gone.run(), home.stands(place)]);
            }

            // Then - no step touches it, and one line says where it is and why
            const says: unknown = expect.stringContaining(
                `@fleet/lore: ~/${place} stays, since it changed after Spwn placed it: `,
            );
            expect(seen).toStrictEqual(edits.map(([what]) => [what, [says], [], true]));
        },
    );

    test.each(cases)(
        'a skill in %s whose mark records nothing stays, and the plan says so, when %s',
        async (...given) => {
            // Given - the skill as an older Spwn marked it
            const [place, , command, plan] = given;
            const home = lair();
            home.copy(place, mark(), false);

            // When - its take-back is planned and runs
            const gone = await plan(home, command);
            const exits = gone.run();

            // Then - it is doubted, not taken
            expect([gone.says, exits, home.stands(place)]).toStrictEqual([
                [
                    expect.stringContaining(
                        `@fleet/lore: ~/${place} stays, since Spwn kept no record of what it placed there and cannot tell whether it changed: `,
                    ),
                ],
                [],
                true,
            ]);
        },
    );

    test('a skill edited between the plan and its step stays', async () => {
        // Given - a take-back planned for the skill as it was placed
        const home = lair();
        home.copy(claudes);
        const gone = await home.removal();

        // When - a person edits it, then the step runs
        writeFileSync(home.at(`${claudes}/SKILL.md`), 'mine\n');
        const exits = gone.run();

        // Then - the step ends well and leaves it
        expect([exits, home.text(`${claudes}/SKILL.md`)]).toStrictEqual([[0], 'mine\n']);
    });

    test('a new commit is not placed over an edited skill, and the plan says so', async () => {
        // Given - the skill placed at another commit, then edited; and one of an older Spwn, alike
        const home = lair();
        home.copy(claudes, mark(undefined, later));
        writeFileSync(home.at(`${claudes}/SKILL.md`), 'mine\n');
        const older = lair();
        older.copy(claudes, mark(undefined, later), false);

        // When - the plugin is planned for Claude Code
        const plan = await home.plan(['claude']);
        const over = await older.plan(['claude']);

        // Then - the edited one is left and named; the other, which says nothing, is placed again as it always was
        expect([plan.does, plan.says]).toStrictEqual([
            [],
            [
                `@fleet/lore: ~/${claudes} stays, since it changed after Spwn placed it: the skill lore is not placed again for claude`,
            ],
        ]);
        expect([over.does.length, over.says]).toStrictEqual([1, []]);
    });

    test('a skill of this commit plans nothing, edited or marked by an older Spwn', async () => {
        // Given - one of each
        const edited = lair();
        edited.copy(claudes);
        writeFileSync(edited.at(`${claudes}/SKILL.md`), 'mine\n');
        const older = lair();
        older.copy(claudes, mark(), false);

        // When - the plugin is planned for Claude Code
        const plans = [await edited.plan(['claude']), await older.plan(['claude'])];

        // Then - nothing is done and nothing is said
        expect(plans.map(({ does, says }) => [does, says])).toStrictEqual([
            [[], []],
            [[], []],
        ]);
    });
});
