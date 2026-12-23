import { button, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { line } from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { app, check, installs } from '../../../../../outbound/engine/fleet/__tests__/drift.ts';
import { opened } from './opened.tsx';

const MARK = '0123456789abcdef';
const NEWER = 'fedcba9876543210';
const RAN = {
    actor: 'you',
    at: '2026-12-13T09:00:00Z',
    call: 'plugins.update',
    outcome: 'done',
    target: 'development-linux',
    took: 120_000,
};
const TITLED = [{ name: '@spwn/node', summary: 'JavaScript.', title: 'Node.js' }];

const old = (name: string, have: string, latest: string, manager?: string) =>
    app(name, 'outdated', { have, latest, ...(manager === undefined ? {} : { manager }) });
const NODE = old('node', '22.1', '24.0', 'brew');
const GIT = old('git', '2.43', '2.51', 'apt');

const planned = (steps: readonly string[], seen = MARK) =>
    line({ answer: { ...(seen === '' ? {} : { seen }), steps, writes: [] } });
const MOVES = 'node: update the formula node (24.0) for node';
const changed = line({
    failure: { code: 'confirmation.changed', seen: NEWER, when: 'It changed since' },
});

type Opened = Awaited<ReturnType<typeof opened>>;
type Look = NonNullable<Parameters<typeof opened>[1]>;
type Visitor = Parameters<Look>[0];
type Engine = Opened['engine'];

const asks = ({ of }: Engine) => of('plugins.update').map(({ input, word }) => [input, word]);
const words = (): string => document.body.textContent ?? '';
const buttons = (label: string): readonly HTMLButtonElement[] =>
    [...document.querySelectorAll('main button')]
        .filter((one) => one instanceof HTMLButtonElement)
        .filter(({ textContent }) => textContent === label);

// value: the nth time the engine was asked about an update, answered.
async function answer(engine: Engine, at: number, told: ReturnType<typeof line>): Promise<void> {
    await engine.came('plugins.update', at);
    engine.of('plugins.update')[at]?.tell(told);
}

const press = async (visitor: Visitor, label: string): Promise<void> => {
    await visitor.click(button(label, { exact: true }));
};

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

                // Then - the question says from which version to which, what else moves, and no time
                await visitor.see(content('Update Node.js on development-linux?'));
                await visitor.see(content('Node.js: 22.1 → 24.0'));
                expect(words()).toContain('Brew also moves icu 74 to 76, installed by Spwn');
                expect(words()).not.toContain('Usually takes');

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
            await answer(engine, 1, line({ answer: {} }));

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
            await visitor.see(content('Update 2 apps on development-linux?'));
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
                await visitor.see(content('Node.js to 24.1'));
                await press(visitor, 'Update');
                await asked.came('plugins.update', 3);
            },
        );

        // Then - the second yes is held to the second plan
        expect(asks(engine)[3]?.[1]).toMatchObject({ seen: NEWER });
    });

    test('an update that failed says why beside the apps, once, and can be asked again', async () => {
        // Given - an update the package manager refuses
        await opened({ rows: [NODE] }, async (visitor, engine) => {
            await press(visitor, 'Update…');
            await answer(engine, 0, planned([MOVES]));
            await press(visitor, 'Update');
            const when = 'node could not be updated: the download stopped';
            await answer(engine, 1, line({ failure: { code: 'plugin.step', when } }));

            // Then - in its place
            await visitor.see(content(when, { exact: false }));
            expect(document.querySelectorAll('main .sx .refusal')).toHaveLength(1);
            expect(words().split(when)).toHaveLength(2);
            expect(buttons('Update…').map(({ disabled }) => disabled)).toStrictEqual([false]);
        });
    });

    test('an engine that marks no plan asks nothing, runs nothing and gives the line to type', async () => {
        // Given - an older engine
        const { engine, text } = await opened({ rows: [NODE] }, async (visitor, asked) => {
            await press(visitor, 'Update…');
            await answer(asked, 0, planned([MOVES], ''));
            await visitor.see(content('Update it in a terminal:', { exact: false }));
        });

        // Then - in place, with no question
        expect(text).toContain('plugins update @spwn/node --on development-linux');
        expect(text).not.toContain('Update node on development-linux?');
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
        expect(text).not.toContain('Update node on development-linux?');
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
});
