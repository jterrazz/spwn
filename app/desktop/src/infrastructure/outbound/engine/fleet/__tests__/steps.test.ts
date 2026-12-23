import { describe, expect, test } from 'vitest';

import { heard, last, line, valueOf } from './bench.ts';
import { told } from './told.ts';

describe('steps', () => {
    test('a plan is asked with no yes, everything it names in its input, and read step by step', async () => {
        // Given - the move of what npm left
        const { engine, fleet } = told();
        const plan = fleet.plan?.({ inputs: { on: 'm1', plugin: 'npm' }, name: 'storage.move' });
        await Promise.resolve();
        engine.of('storage.move')[0]?.tell(
            line({
                answer: { seen: 'a1', steps: ['Copy .npm', 'then delete .npm'], writes: [] },
            }),
        );

        // Then - planned alone, and each step a sentence
        expect(engine.of('storage.move').map((one) => [one.input, one.word])).toStrictEqual([
            [{ machine: 'm1', plugin: 'npm' }, { planned: true }],
        ]);
        await expect(plan).resolves.toStrictEqual({
            mark: 'a1',
            steps: ['Copy .npm', 'Then delete .npm'],
        });
    });

    test('a link and an unlink are planned by the device they name, a link with the host it goes to', async () => {
        // Given - the plans of both
        const { engine, fleet } = told();
        const link = fleet.plan?.({ inputs: { name: 'mini' }, name: 'devices.link' });
        const forget = fleet.plan?.({ inputs: { device: 'mini' }, name: 'devices.forget' });
        await Promise.resolve();
        const connect = 'connect to mini.example over SSH and ask the Spwn there which build it is';
        engine.of('devices.link')[0]?.tell(line({ answer: { seen: 'a1', steps: [connect] } }));
        engine
            .of('devices.forget')[0]
            ?.tell(line({ answer: { seen: 'b2', steps: ['forget the way'] } }));

        // Then - each input whole, no word, and each mark with its steps
        expect(
            ['devices.link', 'devices.forget'].map((name) =>
                engine.of(name).map((one) => [one.input, one.word]),
            ),
        ).toStrictEqual([
            [[{ name: 'mini' }, { planned: true }]],
            [[{ device: 'mini' }, { planned: true }]],
        ]);
        await expect(link).resolves.toMatchObject({ host: 'mini.example', mark: 'a1' });
        await expect(forget).resolves.toStrictEqual({ mark: 'b2', steps: ['Forget the way'] });
    });

    test('an update an older engine cannot show first is said with the line that does it', async () => {
        // Given - the plan of an update, from an engine that marks none
        const { engine, fleet } = told();
        const plan = fleet.plan?.({
            inputs: { on: 'm1', plugin: '@spwn/node' },
            name: 'plugins.update',
        });
        await Promise.resolve();
        engine
            .of('plugins.update')[0]
            ?.tell(line({ answer: { steps: ['node: update node (24.0) with mise for node'] } }));

        // Then - nothing can be asked of it from here
        await expect(plan).rejects.toThrow(
            'Update it in a terminal: spwn-next plugins update @spwn/node --on domekitchen-linux',
        );
    });

    test('an update of this Mac an older engine cannot show first names no machine to type', async () => {
        // Given - the same plan, of this Mac
        const { engine, fleet } = told();
        const plan = fleet.plan?.({
            inputs: { on: 'this-mac', plugin: '@spwn/node' },
            name: 'plugins.update',
        });
        await Promise.resolve();
        engine
            .of('plugins.update')[0]
            ?.tell(line({ answer: { steps: ['node: update node (24.0) with mise for node'] } }));

        // Then - the line a terminal of this Mac takes
        await expect(plan).rejects.toThrow(/plugins update @spwn\/node(?! --on)/u);
    });

    test('a plan that comes with no mark is not read whole, so nothing can be asked of it', async () => {
        // Given - the plan of a sign-out whose account could not be read
        const { engine, fleet } = told();
        const plan = fleet.plan?.({
            inputs: { account: 'gh', on: 'm1' },
            name: 'accounts.sign-out',
        });
        await Promise.resolve();
        engine
            .of('accounts.sign-out')[0]
            ?.tell(line({ answer: { steps: ['Sign m1 out'], writes: [] } }));

        // Then - it says so
        await expect(plan).rejects.toThrow('could not be read whole');
    });

    test('a plan refused says its cause then its repair', async () => {
        // Given - an extension its Machinefile decides
        const { engine, fleet } = told();
        const plan = fleet.plan?.({
            inputs: { extension: 'storage', on: 'm1' },
            name: 'extensions.off',
        });
        await Promise.resolve();
        engine.of('extensions.off')[0]?.tell(
            line({
                failure: {
                    code: 'engine.declared',
                    repair: 'edit `extensions` in its file',
                    when: 'the Machinefile decides',
                },
            }),
        );

        // Then - both, as sentences
        await expect(plan).rejects.toThrow('The Machinefile decides. Edit extensions in its file.');
    });

    test('what npm left is read from the plan of its move; nothing left is nothing to draw', () => {
        // Given - one machine where npm left a folder, then one where it did not
        const [left, none] = [told(), told()];
        const [one, other] = [left, none].map(({ fleet }) => {
            const follow = fleet.left?.('m1');
            return follow === undefined ? [] : heard(follow);
        });
        left.engine.of('storage.move')[0]?.tell(
            line({
                answer: {
                    steps: ['Copy .npm to .local/npm in the home of m1: 1.2 GB'],
                    writes: [],
                },
            }),
        );
        none.engine
            .of('storage.move')[0]
            ?.tell(line({ failure: { code: 'storage.not-misplaced', when: 'nothing to move' } }));

        // Then - the folder, its size and where it goes; and nothing
        expect(valueOf(last(one ?? []))).toStrictEqual({
            from: '.npm',
            plugin: 'npm',
            size: '1.2 GB',
            to: '.local/npm',
        });
        expect(valueOf(last(other ?? []))).toBeUndefined();
    });
});
