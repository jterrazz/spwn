import { button, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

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
            expect(header).toContain('Ready · Installed ruff');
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

            // Then - nothing ran before the answer
            expect(engine.of('machinefile.apply')).toHaveLength(0);
        },
    );

    test('an answer given while another act has the list read again waits for it', async () => {
        // Given - a question on screen, and another act answered beside it
        const { engine } = await spawn('relaunch', async (visitor, { fleet }) => {
            await visitor.click(button('Continue'));
            await visitor.see(button('Start', { exact: false }));
            await fleet.run(checking('lab-2'), { kind: 'yes' });
            document.querySelector<HTMLElement>('[role=alertdialog] .pri')?.click();
            await visitor.see(button('Apply 1 step', { exact: false }));
        });

        // Then - the start was sent once, on the new list
        expect(engine.of('machines.start')).toHaveLength(1);
    });

    test('a list that does not come back pauses in plain words and asks nothing of the guest', async () => {
        // Given - an engine that starts the computer and then stops listing any
        const { engine, header } = await spawn('silent', async (visitor, { time }) => {
            await visitor.see(content('Preparing the installation'));
            time.pass(32_000);
            await visitor.see(button('Continue'));
        });

        // Then - no act on the old list
        expect(header).toContain(
            'Paused · Spwn could not read the list of computers againContinue',
        );
        expect(engine.of('machinefile.apply')).toHaveLength(0);
        expect(engine.of('checks.run')).toHaveLength(0);
    });
});
