import { content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { ABSENT, line } from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { app, listing } from '../../../../../outbound/engine/fleet/__tests__/drift.ts';
import {
    answer,
    asks,
    buttons,
    GIT,
    MARK,
    moved,
    MOVES,
    NODE,
    planned,
    press,
    running,
    TITLED,
} from './asking.ts';
import { opened } from './opened.tsx';

type Engine = Awaited<ReturnType<typeof opened>>['engine'];
const PYTHON = app('python', 'outdated', { have: '3.12', latest: '3.14', manager: 'apt' });

// value: the feed of the operations is held, for the test to tell.
const FED = { library: TITLED, silent: ['operations.list'] };

// value: what the feed of the operations lists, then tells.
async function fed(engine: Engine, ...listed: readonly object[]): Promise<void> {
    await engine.came('operations.list', 0);
    engine.of('operations.list')[0]?.tell(line({ answer: { operations: listed } }));
    await engine.came('operations.watch', 0);
}
const timesSaid = (word: string) => (document.body.textContent?.split(word).length ?? 0) - 1;
const states = (label: string) => buttons(label).map(({ disabled }) => disabled);

describe('underway', () => {
    // invariant: an update is read from the engine, so a page opened again, or one that asked nothing, shows it, and no
    // invariant: second one can start over it.
    test.each(['m1', 'domekitchen-linux'])(
        'an update already running on %s is on its rows, and none can start over it',
        async (name) => {
            // Given - three old apps, and an update this page did not ask, at the second
            const rows = [GIT, NODE, PYTHON];
            const world: typeof FED & { rows: ReturnType<typeof app>[] } = { ...FED, rows };
            await opened(world, async (visitor, engine) => {
                const steps = [
                    ['@spwn/git', 'done'],
                    ['@spwn/node', 'running'],
                ] as const;
                await fed(engine, running(name, steps));

                // Then - the first is updated, the second is under way, the third waits
                await visitor.see(content('Updating…'));
                await visitor.see(content('Updated'));
                expect([states('Update…'), states('Update all 3…')]).toStrictEqual([
                    [true],
                    [true],
                ]);

                world.rows = [
                    app('git', 'present', { have: '2.51', want: '2.51' }),
                    app('node', 'present', { have: '24.0', want: '24.0' }),
                    PYTHON,
                ];
                engine
                    .of('operations.watch')[0]
                    ?.tell(line({ each: running(name, [steps[0], ['@spwn/node', 'done']], 9) }));

                // Then - the Machinefile is read again by itself
                await visitor.see(content('2 installed'));
                expect(states('Update…')).toStrictEqual([false]);
            });
        },
    );

    test('an update that still prepares is on the row of its own app alone', async () => {
        // Given - three old apps, and an update of the second that reads the lists first
        const rows = [GIT, NODE, PYTHON];
        await opened({ ...FED, rows }, async (visitor, engine) => {
            const one = running('m1', [], undefined, '@spwn/node');
            const steps = [{ name: 'refresh the lists of apt', state: 'running' }];
            await fed(engine, { ...one, steps });
            await visitor.see(content('Updating…'));

            // Then - its row says so, and the two others say only that they wait
            const said = buttons('Update…').map(({ disabled, title }) => [disabled, title]);
            const waits = [true, 'One update at a time'];
            expect(said).toStrictEqual([waits, waits]);
            expect(document.body.textContent?.split('Updating…')).toHaveLength(2);
        });
    });

    test.each([
        ['at the second', [], [1, 1, 1]],
        ['between two steps', [{ name: 'refresh the lists of apt', state: 'running' }], [1, 2, 0]],
    ])(
        'an update of every app, %s, is on the rows it is at, and what it moved stays updated',
        async (_where, before, rowed) => {
            // Given - three old apps, and one update of them all that has moved the first
            const steps = [
                ['@spwn/git', 'done'],
                ['@spwn/node', 'running'],
            ] as const;
            const one = running('m1', steps, undefined, '@spwn/git,@spwn/node,@spwn/python');
            const [first, ...rest] = one.steps;
            const now = before.length > 0 ? [first, ...before] : [first, ...rest];
            await opened({ ...FED, rows: [GIT, NODE, PYTHON] }, async (visitor, engine) => {
                await fed(engine, { ...one, steps: now });
                await visitor.see(content('Updated'));

                // Then - the rows updated, under way and waiting
                expect([
                    timesSaid('Updated'),
                    timesSaid('Updating…'),
                    states('Update…').length,
                ]).toStrictEqual(rowed);
            });
        },
    );

    test('an update the engine no longer lists has the Machinefile read again before a button comes back', async () => {
        // Given - two old apps, and an update of the first this page did not ask
        const world: typeof FED & { rows: ReturnType<typeof app>[] } = {
            ...FED,
            rows: [GIT, NODE],
        };
        await opened(world, async (visitor, engine) => {
            await fed(engine, running('m1', [['@spwn/git', 'running']]));
            await visitor.see(content('Updating…'));
            // When - the feed breaks, and the next list has no update
            const rows = [app('git', 'present', { have: '2.51', want: '2.51' }), NODE];
            const read = engine.of('machinefile.list').length;
            world.silent = [...FED.silent, 'machinefile.list'];
            engine.pass(1);
            engine.of('operations.watch')[0]?.tell(ABSENT);
            engine.pass(60_000);
            await engine.came('operations.list', 1);
            engine.of('operations.list')[1]?.tell(line({ answer: { operations: [] } }));

            await engine.came('machinefile.list', read);

            // Then - no button comes back before what it moved is read
            await visitor.gone(content('Updating…'));
            expect(states('Update…')).toStrictEqual([true, true]);
            engine.of('machinefile.list')[read]?.tell(line({ answer: listing(rows, true) }));
            await visitor.see(content('1 installed'));
            expect(states('Update…')).toStrictEqual([false]);
        });
    });

    test.each(['read', 'asked'])(
        'an update %s on the page that moved an app gives the buttons back when the read after it fails',
        async (whose) => {
            // Given - two old apps, and an update that moves the first, of the engine or of this page
            const world: typeof FED & { rows: ReturnType<typeof app>[] } = {
                ...FED,
                rows: [GIT, NODE],
            };
            await opened(world, async (visitor, engine) => {
                const isAsked = whose === 'asked';
                const over = Date.parse('2026-12-13T10:00:01Z');
                await fed(engine, ...(isAsked ? [] : [running('m1', [['@spwn/git', 'running']])]));
                if (isAsked) {
                    buttons('Update…')[0]?.click();
                    await answer(engine, 0, planned([MOVES]));
                    await press(visitor, 'Update');
                    await engine.came('plugins.update', 1);
                }
                await visitor.see(content('Updating…'));
                expect(states('Update…')).not.toContain(false);

                // When - it ends, and the Machinefile cannot be read again
                const read = engine.of('machinefile.list').length;
                world.silent = [...FED.silent, 'machinefile.list'];
                if (isAsked) {
                    await answer(engine, 1, moved(['@spwn/git']));
                } else {
                    engine
                        .of('operations.watch')[0]
                        ?.tell(line({ each: running('m1', [['@spwn/git', 'done']], over) }));
                }
                await engine.came('machinefile.list', read);
                await visitor.see(content('Updated'));
                engine.of('machinefile.list')[read]?.tell(ABSENT);

                // Then - what it moved is no longer waited for, and each button can be pressed
                await visitor.gone(content('Updated'));
                expect(states('Update…')).toStrictEqual([false, false]);
            });
        },
    );

    test.each(['Preparing…', 'Updating…'])(
        'an update asked here that is still %s keeps the buttons away when a read of the Machinefile fails',
        async (said) => {
            // Given - two old apps, and an update of the first asked here
            const world: typeof FED & { rows: ReturnType<typeof app>[] } = {
                ...FED,
                rows: [GIT, NODE],
            };
            await opened(world, async (visitor, engine) => {
                await fed(engine);
                buttons('Update…')[0]?.click();
                await engine.came('plugins.update', 0);

                // When - an update asked elsewhere ends, and the Machinefile it has read again cannot be
                const read = engine.of('machinefile.list').length;
                const over = Date.parse('2026-12-13T10:00:01Z');
                world.silent = [...FED.silent, 'machinefile.list'];
                engine
                    .of('operations.watch')[0]
                    ?.tell(line({ each: running('m1', [['@spwn/node', 'done']], over) }));
                await engine.came('machinefile.list', read);
                if (said === 'Updating…') {
                    await answer(engine, 0, planned([MOVES]));
                    await press(visitor, 'Update');
                    await engine.came('plugins.update', 1);
                }
                engine.of('machinefile.list').at(-1)?.tell(ABSENT);
                await visitor.see(content('no engine answers'));

                // Then - the one asked here is still waited for, and no button can be pressed
                await visitor.see(content(said));
                expect(states('Update…')).toStrictEqual([true]);
            });
        },
    );

    test('an update running on another machine leaves this one alone', async () => {
        // Given - two old apps here, one of them updating, and an update of the other elsewhere
        const elsewhere = running('tmp-bench9', [['@spwn/node', 'done']]);
        const here = { ...running('m1', [['@spwn/git', 'running']]), id: 'u2' };
        const { text } = await opened({ ...FED, rows: [NODE, GIT] }, async (visitor, engine) => {
            await fed(engine, elsewhere, here);
            await visitor.see(content('Updating…'));
        });

        // Then - what moved there is not said to have moved here
        expect(text).not.toContain('Updated');
    });

    test('the question of an application of this Mac says to close it, and that of a command does not', async () => {
        // Given - an old application and an old command, both of Homebrew
        const zed = app('zed', 'outdated', { have: '1.1', latest: '1.2', manager: 'cask' });
        const cask = 'zed: update the cask zed (1.2) for zed';
        const said = 'zed is replaced. Close it first if it is open.';
        const asking = async (at: string, steps: readonly string[]): Promise<string> => {
            let question = '';
            await opened({ at, library: TITLED, rows: [NODE, zed] }, async (visitor, engine) => {
                await press(visitor, 'Update all 2…');
                await answer(engine, 0, planned(steps));
                await visitor.see(content('installs the new version', { exact: false }));
                question = document.body.textContent ?? '';
            });
            return question;
        };

        // Then - on this Mac alone, for the application alone
        await expect(asking('This Mac', [MOVES, cask])).resolves.toContain(said);
        await expect(asking('This Mac', [MOVES])).resolves.not.toContain('Close it first');
        await expect(asking('m1', [MOVES, cask])).resolves.not.toContain('Close it first');
    });

    test('an old app of this Mac is updated with the same question, plan and mark', async () => {
        // Given - one old app of this Mac, and one of the App Store
        const keynote = app('keynote', 'outdated', {
            have: '14.0',
            latest: '14.1',
            manager: 'mas',
        });
        const { engine, text } = await opened(
            { at: 'This Mac', library: TITLED, rows: [NODE, keynote] },
            async (visitor, asked) => {
                await press(visitor, 'Update…');
                await answer(asked, 0, planned([MOVES]));
                await visitor.see(content('Update Node.js on Mac mini?'));
                await visitor.see(content('Node.js: 22.1 → 24.0'));
                await press(visitor, 'Update');
                await asked.came('plugins.update', 1);
            },
        );

        // Then - held to that plan, on this Mac
        expect(text).toContain('The App Store updates it');
        expect(asks(engine)).toStrictEqual([
            [{ machine: 'This Mac', plugin: '@spwn/node' }, { planned: true }],
            [{ machine: 'This Mac' }, { seen: MARK, target: '@spwn/node', typed: '@spwn/node' }],
        ]);
    });
});
