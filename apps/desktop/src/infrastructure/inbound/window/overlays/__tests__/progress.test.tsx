import { button, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { line } from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { checking } from '../next.ts';
import { spawn } from './pressed.tsx';

describe('progress', () => {
    test.each([1, 2, 4, 6, 9])(
        'one press reaches Ready however late answers come (%i)',
        async (seed) => {
            // Given - an engine in another process, its lists read again after every act
            const { engine, header } = await spawn('', undefined, seed);

            // Then - the whole list ran once
            const ran = ['machines.create', 'machines.start', 'machinefile.apply', 'checks.run'];
            expect(ran.map((call) => engine.of(call).length)).toStrictEqual([1, 1, 1, 1]);
            expect(header).toContain('Ready.');
        },
    );

    test.each([1, 4, 9])(
        'its Continue asks for the plan after its own start (%i)',
        async (seed) => {
            // Given - a setup resumed on a stopped computer
            const { engine } = await spawn(
                'relaunch',
                async (visitor) => {
                    await visitor.click(button('Continue'));
                    await visitor.click(button('Start', { exact: false }));
                    await visitor.see(button('Apply 1 step', { exact: false }));
                },
                seed,
            );

            // Then - Lab started once and the plan still waits for approval
            expect(engine.of('machines.start').map(({ word }) => word)).toStrictEqual([
                { confirmed: true, target: 'lab-2' },
            ]);
            expect(engine.of('machinefile.apply')).toStrictEqual([]);
        },
    );

    test('an answer given while another act has the list read again waits for it', async () => {
        // Given - a question on screen, and another act answered beside it
        const { engine } = await spawn('relaunch', async (visitor, { fleet }) => {
            await visitor.click(button('Continue'));
            await visitor.see(button('Start', { exact: false }));
            // When - a check refreshes the list just as the owner agrees to start Lab
            await fleet.run(checking('lab-2'), { kind: 'yes' });
            document.querySelector<HTMLElement>('[role=alertdialog] .pri')?.click();
            await visitor.see(button('Apply 1 step', { exact: false }));
        });

        // Then - the refreshed list still starts only Lab and installs nothing yet
        expect(engine.of('machines.start').map(({ word }) => word)).toStrictEqual([
            { confirmed: true, target: 'lab-2' },
        ]);
        expect(engine.of('machinefile.apply')).toStrictEqual([]);
    });

    test('a list that does not come back pauses in plain words and asks nothing of the guest', async () => {
        // Given - an engine that starts the computer, stops listing any, then lists them again
        let held = '';
        const { engine, header } = await spawn('silent', async (visitor, { time, ...one }) => {
            await visitor.see(content('Preparing the installation'));
            time.pass(32_000);
            await visitor.see(content('Paused', { exact: true }));
            held = document.querySelector('main .setup-overview')?.textContent ?? '';
            time.pass(1000);
            const guest = { id: 'lab-2', name: 'Lab', state: 'running' };
            one.engine
                .of('machines.list')
                .at(-1)
                ?.tell(line({ answer: { machines: [guest] } }));
            await visitor.see(button('Continue'));
        });

        // Then - the notice of the list has the one button until it is back, and no act used the old list
        expect(held).not.toContain('Continue');
        expect(header).toContain('Paused · The list of computers is backContinue');
        expect(engine.of('machinefile.apply')).toHaveLength(0);
        expect(engine.of('checks.run')).toHaveLength(0);
    });

    test('a computer between two powers is drawn asleep: nothing says it will leave them', async () => {
        // Given - a setup whose computer the engine then lists as starting, with no act of the window on it
        let life: null | string | undefined;
        await spawn('silent', async (visitor, { time, ...one }) => {
            await visitor.see(content('Preparing the installation'));
            time.pass(32_000);
            await visitor.see(content('Paused', { exact: true }));
            time.pass(1000);
            const guest = { id: 'lab-2', name: 'Lab', state: 'starting' };
            one.engine
                .of('machines.list')
                .at(-1)
                ?.tell(line({ answer: { machines: [guest] } }));
            await visitor.see(content('Waiting for the computer to start or stop'));
            life = document.querySelector<HTMLElement>('main .computer')?.dataset.life;
        });

        // Then - its card does not move
        expect(life).toBe('asleep');
    });
});
