import { content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { line } from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { app, check, installs } from '../../../../../outbound/engine/fleet/__tests__/drift.ts';
import {
    answer,
    asks,
    buttons,
    changed,
    GIT,
    MARK,
    moved,
    MOVES,
    NEWER,
    NODE,
    old,
    planned,
    press,
    RAN,
    TITLED,
    words,
} from './asking.ts';
import { opened } from './opened.tsx';

const CHANGED = 'jq: left jq, the installed copy changed. An apply replaces it';
const JQ = app('jq', 'outdated', { have: '1.6', latest: '1.7', manager: 'apt' });
const LEFT = { ...JQ, why: 'an update leaves it: the installed copy changed' };

describe('updates', () => {
    test('an old app is updated on a yes to what will change, held to the plan that was read', async () => {
        // Given - one old app, whose update moves another package too
        const { engine } = await opened(
            { library: TITLED, lines: [RAN, RAN, RAN], rows: [NODE] },
            async (visitor, asked) => {
                await press(visitor, 'Update…');
                await answer(
                    asked,
                    0,
                    planned([MOVES, 'brew also moves icu 74 to 76, installed by Spwn']),
                );

                // Then - the question says from which version to which, what else moves, and how long
                await visitor.see(content('Update Node.js on domekitchen-linux?'));
                await visitor.see(content('Node.js: 22.1 → 24.0'));
                expect(words()).toContain('Brew also moves icu 74 to 76, installed by Spwn');
                await visitor.see(content('Usually takes', { exact: false }));

                await press(visitor, 'Update');
                await asked.came('plugins.update', 1);
            },
        );

        // Then - it leaves as that one app, on that machine, with the mark of that plan
        expect(asks(engine)).toStrictEqual([
            [{ machine: 'm1', plugin: '@spwn/node' }, { planned: true }],
            [{ machine: 'm1' }, { seen: MARK, target: '@spwn/node', typed: '@spwn/node' }],
        ]);
    });

    test('an update is timed by past updates of the very same apps, and by nothing else', async () => {
        // Given - three past updates of both apps, and a question about one
        const both = { ...RAN, part: '@spwn/git,@spwn/node' };
        const world = { library: TITLED, lines: [both, both, both], rows: [NODE, GIT] };
        await opened(world, async (visitor, engine) => {
            const shown = async (label: string, steps: readonly string[], at: number) => {
                buttons(label)[0]?.click();
                await answer(engine, at, planned(steps));
                await visitor.see(content('Spwn installs the new version', { exact: false }));
                return words().includes('Usually takes');
            };
            const alone = await shown('Update…', [MOVES], 0);
            await press(visitor, 'Cancel');
            const together = await shown(
                'Update all 2…',
                ['git: update git (2.51) with apt for git, as root', MOVES],
                1,
            );

            // Then - one alone says no time, and both say theirs
            expect([alone, together]).toStrictEqual([false, true]);
        });
    });

    test('a row says it is updating, and reads installed once its Machinefile is read again', async () => {
        // Given - two old apps, one of them confirmed
        const world: { library: typeof TITLED; rows: ReturnType<typeof app>[] } = {
            library: TITLED,
            rows: [NODE, GIT],
        };
        await opened(world, async (visitor, engine) => {
            buttons('Update…')[0]?.click();
            await visitor.see(content('Preparing…'));
            await answer(engine, 0, planned([MOVES]));
            await press(visitor, 'Update');

            // Then - its row says so, and the other waits
            await visitor.see(content('Updating…'));
            expect(buttons('Update…').map(({ disabled }) => disabled)).toStrictEqual([true]);
            expect(buttons('Update all 2…').map(({ disabled }) => disabled)).toStrictEqual([true]);

            world.rows = [app('node', 'present', { have: '24.0', want: '24.0' }), GIT];
            await answer(engine, 1, moved(['@spwn/node']));

            // Then - it is one of those installed, and the other can be updated
            await visitor.see(content('1 installed'));
            expect(buttons('Update…').map(({ disabled }) => disabled)).toStrictEqual([false]);
            expect(words()).not.toMatch(/Updating…|22\.1/u);
        });
    });

    test('several old apps are updated together, those the window can move and no other', async () => {
        // Given - three old apps, one of the App Store
        const rows = [NODE, GIT, old('keynote', '14.0', '14.1', 'mas')];
        const { engine } = await opened({ library: TITLED, rows }, async (visitor, asked) => {
            await press(visitor, 'Update all 2…');
            await answer(
                asked,
                0,
                planned([
                    'refresh the lists of apt: each version shown below was read',
                    MOVES,
                    'git: update git (2.51) with apt for git, as root',
                ]),
            );

            // Then - each has its line, and what only reads is left to the details
            await visitor.see(content('Update 2 apps on domekitchen-linux?'));
            await visitor.see(content('Node.js: 22.1 → 24.0'));
            await visitor.see(content('git: 2.43 → 2.51', { exact: false }));
            await visitor.see(content('needs administrator rights', { exact: false }));
            await press(visitor, 'Update');
            await asked.came('plugins.update', 1);
        });
        expect(asks(engine)[1]).toStrictEqual([
            { machine: 'm1' },
            { seen: MARK, target: '@spwn/node @spwn/git', typed: '@spwn/node @spwn/git' },
        ]);
    });

    test('a newer version that arrived meanwhile runs nothing, and is asked about again', async () => {
        // Given - an update confirmed on a version that is no longer the newest
        const { engine } = await opened(
            { library: TITLED, rows: [NODE] },
            async (visitor, asked) => {
                await press(visitor, 'Update…');
                await answer(asked, 0, planned([MOVES]));
                await press(visitor, 'Update');
                await answer(asked, 1, changed);
                await answer(asked, 2, planned([MOVES.replace('24.0', '24.1')], NEWER));

                // Then - the question says so, with the version there is now
                await visitor.see(content('It changed since it was shown. Nothing was done.'));
                await visitor.see(content('Node.js: 22.1 → 24.1'));
                await press(visitor, 'Update');
                await asked.came('plugins.update', 3);
            },
        );

        // Then - the second yes is held to the second plan
        expect(asks(engine)[3]?.[1]).toMatchObject({ seen: NEWER });
    });

    test('an update that failed half way names its app, those updated before it and those not started', async () => {
        // Given - three old apps, the second of which its package manager cannot move
        const rows = [GIT, NODE, old('python', '3.12', '3.14', 'apt')];
        const world = { library: TITLED, rows };
        await opened(world, async (visitor, engine) => {
            await press(visitor, 'Update all 3…');
            await answer(
                engine,
                0,
                planned([
                    MOVES,
                    'git: update git (2.51) with apt for git',
                    'python: update python3 (3.14) with apt for python',
                ]),
            );

            // Then - the question keeps the order of the page
            await visitor.see(content('Update 3 apps on domekitchen-linux?'));
            await visitor.see(content('git: 2.43', { exact: false }));
            const lines = words();
            const places = ['git: 2.43', 'Node.js: 22.1', 'python: 3.12'].map((one) =>
                lines.indexOf(one),
            );
            expect(places).toStrictEqual(places.toSorted((one, other) => one - other));
            expect(places).not.toContain(-1);
            await press(visitor, 'Update');
            world.rows = [app('git', 'present', { have: '2.51', want: '2.51' }), ...rows.slice(1)];
            await answer(
                engine,
                1,
                line({
                    failure: {
                        code: 'plugins.step-failed',
                        subject:
                            '@spwn/node: update the formula node (24.0) for @spwn/node (exit 1); updated before it: @spwn/git; not tried: @spwn/python',
                        when: 'a command failed during planning or installation. Check the machine for partial changes',
                    },
                }),
            );

            // Then - in its place, once, and the page read again shows what did move
            await visitor.see(content('1 installed'));
            const said =
                'Node.js could not be updated: its package manager stopped with an error (exit 1). git was updated before it. python was not started.';
            await visitor.see(content(said, { exact: false }));
            expect(document.querySelectorAll('main .sx .refusal')).toHaveLength(1);
            expect(words().split(said)).toHaveLength(2);
            expect(buttons('Update…').map(({ disabled }) => disabled)).toStrictEqual([
                false,
                false,
            ]);
        });
    });

    test('an engine that marks no plan asks nothing, runs nothing and gives the line to type', async () => {
        // Given - a plan with no mark
        const { engine, text } = await opened({ rows: [NODE] }, async (visitor, asked) => {
            await press(visitor, 'Update…');
            await answer(asked, 0, planned([MOVES], ''));
            await visitor.see(content('Update it in a terminal:', { exact: false }));
        });

        // Then - in place, with no question
        expect(text).toContain('plugins update @spwn/node --on domekitchen-linux');
        expect(text).not.toContain('Update node on domekitchen-linux?');
        expect(asks(engine)).toHaveLength(1);
    });

    test('an app already moved has nothing left to ask', async () => {
        // Given - a plan with no step
        const { engine, text } = await opened({ rows: [NODE] }, async (visitor, asked) => {
            await press(visitor, 'Update…');
            await answer(asked, 0, planned([]));
            await visitor.see(content('There is nothing left to update here.', { exact: false }));
        });

        // Then - it says so in place, with no question
        expect(text).not.toContain('Update node on domekitchen-linux?');
        expect(asks(engine)).toHaveLength(1);
    });

    test('an app the window cannot move says who does', async () => {
        // Given - one app for each way that is not the engine's
        const rows = [
            old('keynote', '14.0', '14.1', 'mas'),
            old('tailscale', '1.80', '1.90', 'pkg'),
            old('rustup', '1.27', '1.28', 'script'),
            old('jq', '1.6', '1.7'),
        ];
        const { text } = await opened({ rows, steps: [installs('jq')] }, async () => {
            expect(buttons('Update…')).toHaveLength(0);
        });

        // Then - in plain words, and no update of them all
        expect(text).toMatch(
            /keynote[^]*The App Store updates it[^]*tailscale[^]*Update it by hand[^]*rustup[^]*Update it by hand[^]*jq[^]*Update it in a terminal/u,
        );
        expect(text).not.toContain('Update all');
    });

    test('a machine this Mac cannot act on keeps the words of the terminal', async () => {
        // Given - two old apps where no act can be asked
        const { text } = await opened({ built: false, rows: [NODE, GIT] });

        // Then - no button
        expect(text).toContain('Update it in a terminal');
        expect(text).not.toContain('Update…');
        expect(text).not.toContain('Update all');
    });

    test('one old app alone has no update of them all', async () => {
        // Given - one old app, and a sign in that failed
        const { text } = await opened({
            rows: [
                NODE,
                check('github-auth', 'needs a look', { have: 'signed out', signin: 'gh' }),
            ],
        });

        // Then - its own button only
        expect(text).toContain('Update…');
        expect(text).not.toContain('Update all');
    });

    test('an app whose copy was changed by hand says so and is not among those to update', async () => {
        // Given - two old apps and one the engine leaves
        const rows = [NODE, GIT, LEFT];
        const { engine, text } = await opened({ library: TITLED, rows }, async (visitor, asked) => {
            // Then - its row has no button, and the count is of the two others
            expect(buttons('Update…')).toHaveLength(2);
            await press(visitor, 'Update all 2…');
            await asked.came('plugins.update', 0);
        });
        expect(text).toMatch(/jq[^]*Changed by hand, Spwn leaves it/u);
        expect(asks(engine)[0]?.[0]).toMatchObject({ plugin: '@spwn/node @spwn/git' });
    });

    test('an app left since the row was read is not in the question, and the end says it was left', async () => {
        // Given - two old apps, one of which the engine now leaves
        const { text } = await opened(
            { library: TITLED, rows: [NODE, JQ] },
            async (visitor, engine) => {
                await press(visitor, 'Update all 2…');
                await answer(engine, 0, planned([CHANGED, MOVES]));

                // Then - it is the question of the one that moves
                await visitor.see(content('Update Node.js on domekitchen-linux?'));
                await press(visitor, 'Update');
                await answer(engine, 1, moved(['@spwn/node'], [CHANGED]));
                await visitor.see(
                    content('Updated Node.js on domekitchen-linux. jq was left: changed by hand.', {
                        exact: false,
                    }),
                );
            },
        );
        expect(text).not.toContain('Updated 2 apps');
    });

    test('an update that would leave every app asks nothing and says why', async () => {
        // Given - one old app the engine now leaves
        const { engine, text } = await opened({ rows: [JQ] }, async (visitor, asked) => {
            await press(visitor, 'Update…');
            await answer(asked, 0, planned([CHANGED]));
            await visitor.see(
                content('Nothing was updated. jq was left: changed by hand.', { exact: false }),
            );
        });

        // Then - no question, and nothing ran
        expect(text).not.toContain('Update jq on');
        expect(asks(engine)).toHaveLength(1);
    });
});
