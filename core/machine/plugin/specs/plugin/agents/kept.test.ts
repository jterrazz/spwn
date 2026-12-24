import { settled } from '@spwn/test/double';
import {
    chmodSync,
    lstatSync,
    mkdirSync,
    readFileSync,
    renameSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Manifest } from '../../../../../plugin/manifest.ts';
import {
    agentRemovals,
    agentSteps,
    homeOf,
    pathsOf,
} from '../../../internal/application/agentry.ts';
import { isSaid, markLine } from '../../../internal/domain/agented.ts';
import type { Given } from '../../../internal/domain/agented.ts';
import { agents } from '../../../internal/domain/agents.ts';
import { keeping } from '../../../internal/domain/kept.ts';
import { owner, ran, roots, shell, world } from '../__setup__/shell.ts';

const commit = '0123456789abcdef0123456789abcdef01234567';
const shared = '.agents/skills/lore';
const claudes = '.claude/skills/lore';

const from = { path: 'skills/lore', ref: commit, repo: 'someone/lore' };
// value: the file of the plugin once it gives no skill.
const bare: Manifest = { internal: false, summary: 'Lore.' };

const manifest: Manifest = {
    internal: false,
    skills: [{ ...from, name: 'lore', summary: 'Lore.' }],
    summary: 'Lore.',
};

// value: the mark of the skill `lore` as the plugin given placed it, at the commit given.
function mark(plugin = owner.plugin, at = commit): string {
    return `${markLine({ ...from, ref: at }, { ...owner, plugin })}\n`;
}

// value: the sum of all a folder holds, as Spwn takes it.
function digestOf(folder: string): string {
    const taking = [...keeping, 'digest "$1"'].join('\n');
    return Bun.spawnSync(['/bin/sh', '-c', taking, 'sh', folder]).stdout.toString();
}

// value: the steps that take the plugin back from a home as it was read.
function removed(home: Parameters<typeof agentRemovals>[1]['home']): readonly Given[] {
    const { skills } = manifest;
    return agentRemovals(owner.plugin, { agents, home, skills }).map((step) => ({ step }));
}

// value: a home of this computer's own whose folders of the skill `lore` are written, linked and read by the real shell.
function lair() {
    const { home } = world();
    const at = (path: string): string => join(home, path);
    const machine = shell(home, '/usr/bin:/bin');
    const planned = (given: readonly Given[]) => {
        const acts = given.filter((one) => !isSaid(one.step));
        return {
            acts,
            does: acts.map((one) => one.step.does()),
            run: (told: (word: string) => string = (word) => word): readonly number[] =>
                acts.map((one) => ran(home, one.step.run().map(told))),
            says: given.filter((one) => isSaid(one.step)).map((one) => one.step.does()),
        };
    };
    return {
        at,
        // value: the skill as Spwn places it: two files, one that runs, a link between them, and the mark, which says the sum
        // of them unless it is told to say none.
        copy: (place: string, marked = mark(), recorded = true): void => {
            mkdirSync(at(`${place}/scripts`), { recursive: true });
            writeFileSync(at(`${place}/SKILL.md`), '---\nname: lore\n---\nLore.\n');
            writeFileSync(at(`${place}/scripts/run.sh`), 'echo lore\n', { mode: 0o755 });
            symlinkSync('scripts/run.sh', at(`${place}/run`));
            const line = recorded ? `${marked.trimEnd()} ${digestOf(at(place))}` : marked;
            writeFileSync(at(`${place}/.spwn-skill`), line);
        },
        // value: what a plan of the agents given holds for the plugin: its steps, and the lines it only says.
        plan: async (
            commands: readonly string[] = ['codex', 'gemini', 'claude'],
            held?: Parameters<typeof agentSteps>[2]['held'],
            file: Manifest = manifest,
        ) => {
            const found = agents.filter((one) => commands.includes(one.command));
            const seen = await homeOf(background(), machine, pathsOf([file], found));
            return planned(
                agentSteps(owner, file, {
                    accounts: new Set(),
                    agents: found,
                    home: seen,
                    unserved: [],
                    ...(held === undefined ? {} : { held }),
                }),
            );
        },
        // value: what the plugin taken back holds, by what the home says alone.
        removal: async () => {
            const seen = await homeOf(background(), machine, pathsOf([{}], agents));
            return planned(removed(seen));
        },
        stands: (path: string): boolean =>
            lstatSync(at(path), { throwIfNoEntry: false }) !== undefined,
        text: (path: string): string => readFileSync(at(path), 'utf8'),
    };
}

type Lair = ReturnType<typeof lair>;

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
            // Given - the skill, its mark with no sum of what was placed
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

    test.each(cases)('the Finder’s file in %s counts for nothing when %s', async (...given) => {
        // Given - the skill, the file the Finder writes in a folder, and a link and a folder of that name
        const [place, , command, plan] = given;
        const [finder, link, folder] = [lair(), lair(), lair()];
        for (const home of [finder, link, folder]) {
            home.copy(place);
        }
        writeFileSync(finder.at(`${place}/.DS_Store`), 'icons');
        writeFileSync(finder.at(`${place}/scripts/.DS_Store`), 'icons');
        symlinkSync('SKILL.md', link.at(`${place}/.DS_Store`));
        mkdirSync(folder.at(`${place}/.DS_Store`));

        // When - each take-back is planned and runs
        const stands: boolean[] = [];
        for (const home of [finder, link, folder]) {
            const gone = await plan(home, command);
            gone.run();
            stands.push(home.stands(place));
        }

        // Then - the file goes with the skill, and what is not the Finder's keeps it
        expect(stands).toStrictEqual([false, true, true]);
    });

    test('a skill whose mark was emptied stays, and is named by an update and by a removal', async () => {
        // Given - the skill, its mark emptied by a person
        const home = lair();
        home.copy(claudes);
        writeFileSync(home.at(`${claudes}/.spwn-skill`), '');

        // When - its plugin is planned, then taken back
        const plans = [await home.plan(['claude']), await home.removal()];

        // Then - no step touches it, and each says where it is and why
        const why = `@fleet/lore: ~/${claudes} stays, since its .spwn-skill no longer says what Spwn placed there: `;
        expect(plans.map(({ does, says }) => [does, says])).toStrictEqual([
            [[], [`${why}the skill lore is not placed again for claude`]],
            [[], [`${why}the agents still read it`]],
        ]);
    });

    test('a copy in a folder Spwn does not place skills in is neither named nor taken', async () => {
        // Given - the skill in the shared folder, and copies with Spwn's mark in Codex's and Gemini's own
        const home = lair();
        const others = ['.codex/skills/lore', '.gemini/skills/lore'];
        for (const place of [shared, ...others]) {
            home.copy(place);
        }

        // When - its plugin is planned, then taken back
        const plan = await home.plan(['codex', 'gemini']);
        const gone = await home.removal();
        gone.run();

        // Then - the shared one alone goes, and the others stand
        expect([plan.does, plan.says, gone.does.length, gone.says]).toStrictEqual([[], [], 1, []]);
        expect([shared, ...others].map((place) => home.stands(place))).toStrictEqual([
            false,
            true,
            true,
        ]);
    });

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
        // Given - the skill placed at another commit, then edited; and one whose mark holds no sum
        const home = lair();
        home.copy(claudes, mark(undefined, later));
        writeFileSync(home.at(`${claudes}/SKILL.md`), 'mine\n');
        const untold = lair();
        untold.copy(claudes, mark(undefined, later), false);

        // When - the plugin is planned for Claude Code
        const plan = await home.plan(['claude']);
        const over = await untold.plan(['claude']);

        // Then - each is left and named, with why
        expect([plan.does, plan.says]).toStrictEqual([
            [],
            [
                `@fleet/lore: ~/${claudes} stays, since it changed after Spwn placed it: the skill lore is not placed again for claude`,
            ],
        ]);
        expect([over.does, over.says]).toStrictEqual([
            [],
            [
                `@fleet/lore: ~/${claudes} stays, since its mark does not say what Spwn placed there, so Spwn cannot tell whether you changed it (to get the new one, delete that folder, then update again): the skill lore is not placed again for claude`,
            ],
        ]);
    });

    test('a skill of this commit plans nothing, edited or marked with no sum', async () => {
        // Given - one of each
        const edited = lair();
        edited.copy(claudes);
        writeFileSync(edited.at(`${claudes}/SKILL.md`), 'mine\n');
        const untold = lair();
        untold.copy(claudes, mark(), false);

        // When - the plugin is planned for Claude Code
        const plans = [await edited.plan(['claude']), await untold.plan(['claude'])];

        // Then - nothing is done and nothing is said
        expect(plans.map(({ does, says }) => [does, says])).toStrictEqual([
            [[], []],
            [[], []],
        ]);
    });
});
