import { content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { ABSENT, line } from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { app } from '../../../../../outbound/engine/fleet/__tests__/drift.ts';
import {
    answer,
    asks,
    buttons,
    GIT,
    MARK,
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

// value: what the feed of the operations lists, then tells.
async function fed(engine: Engine, ...listed: readonly object[]): Promise<void> {
    await engine.came('operations.list', 0);
    engine.of('operations.list')[0]?.tell(line({ answer: { operations: listed } }));
    await engine.came('operations.watch', 0);
}
const states = (label: string) => buttons(label).map(({ disabled }) => disabled);

describe('underway', () => {
    // invariant: an update is read from the engine, so a page opened again, or one that asked nothing, shows it, and no
    // invariant: second one can start over it.
    test.each(['m1', 'development-linux'])(
        'an update already running on %s is on its rows, and none can start over it',
        async (name) => {
            // Given - three old apps, and an update this page did not ask, at the second
            const rows = [GIT, NODE, PYTHON];
            const world: { library: typeof TITLED; rows: ReturnType<typeof app>[] } = {
                library: TITLED,
                rows,
            };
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

    test('an update the engine no longer lists has the Machinefile read again before a button comes back', async () => {
        // Given - two old apps, and an update of the first this page did not ask
        const world: { library: typeof TITLED; rows: ReturnType<typeof app>[] } = {
            library: TITLED,
            rows: [GIT, NODE],
        };
        await opened(world, async (visitor, engine) => {
            await fed(engine, running('m1', [['@spwn/git', 'running']]));
            await visitor.see(content('Updating…'));
            const seen = new Set<string>();
            const watching = new MutationObserver(() => {
                for (const disabled of states('Update…')) {
                    seen.add(disabled ? 'held' : `free, ${String(buttons('Update…').length)} old`);
                }
            });
            watching.observe(document.body, { attributes: true, childList: true, subtree: true });

            // When - the feed breaks, and the next list has no update
            world.rows = [app('git', 'present', { have: '2.51', want: '2.51' }), NODE];
            engine.pass(1);
            engine.of('operations.watch')[0]?.tell(ABSENT);
            engine.pass(60_000);
            await engine.came('operations.list', 1);
            engine.of('operations.list')[1]?.tell(line({ answer: { operations: [] } }));

            // Then - what it moved is read, and only then can the other be updated
            await visitor.see(content('1 installed'));
            watching.disconnect();
            expect(states('Update…')).toStrictEqual([false]);
            expect(seen).not.toContain('free, 2 old');
        });
    });

    test('an update running on another machine leaves this one alone', async () => {
        // Given - two old apps here, one of them updating, and an update of the other elsewhere
        const elsewhere = running('tmp-bench4', [['@spwn/node', 'done']]);
        const here = { ...running('m1', [['@spwn/git', 'running']]), id: 'u2' };
        const { text } = await opened(
            { library: TITLED, rows: [NODE, GIT] },
            async (visitor, engine) => {
                await fed(engine, elsewhere, here);
                await visitor.see(content('Updating…'));
            },
        );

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
