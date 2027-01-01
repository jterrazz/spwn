import { button, content, dialog, within } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { spawn } from './pressed.tsx';

// value: the sentence in the sheet itself. The window also speaks it to a screen reader.
const asked = within(dialog('New machine'), content('Check the steps again', { exact: false }));

describe('layered', () => {
    test('the sheet parts what the press covers from what waits for a review', async () => {
        // Given - a job with a pack Spwn cannot list
        const { sheet } = await spawn('packs');

        // Then - installation and checks come after the review, never among the covered steps
        expect(sheet).toMatch(
            /Create this computer.*Start it.*One click covers this\. You then review the rest:.*Install 1 tool.*agent-base.*Check that everything/u,
        );
    });

    test('one press asks for the plan a pack job waits on', async () => {
        // Given - the Developer job includes a pack the owner has yet to review
        const { engine } = await spawn('packs', async (visitor) => {
            // When - the owner opens the plan and leaves both steps unsigned
            await visitor.click(button('Review the plan…'));
            await visitor.see(content('Apply its Machinefile to Lab?'));
            await visitor.see(content('Install ruff 1.0'));
            await visitor.see(content('Install agent-base'));
            await visitor.see(button('Apply 2 steps', { exact: false }));
        });

        // Then - only the chosen computer starts and no installation or check follows
        expect(engine.of('machines.create').map(({ word, input }) => [word, input])).toStrictEqual([
            [{ confirmed: true }, { from: '@spwn/developer', name: 'Lab' }],
        ]);
        expect(engine.of('machines.start').map((one) => one.word)).toStrictEqual([
            { confirmed: true, target: 'lab-2' },
        ]);
        expect(engine.of('machinefile.apply')).toStrictEqual([]);
        expect(engine.of('checks.run')).toStrictEqual([]);
    });

    test('a job that changed since the sheet opened is shown again before anything is made', async () => {
        // Given - a file read with other tools at the press
        let again = '';
        const { engine } = await spawn('edited', async (visitor) => {
            await visitor.see(asked);
            again = document.querySelector('.spw')?.textContent ?? '';
        });

        // Then - no request left and the sheet lists what the file holds now
        expect(engine.of('machines.create')).toHaveLength(0);
        expect(again).toContain('Install 1 toolother');
    });

    test('the second press creates the reviewed computer and pauses for any extra step', async () => {
        // Given - the owner sees the changed list of tools before creating Lab
        const { engine } = await spawn('edited', async (visitor) => {
            await visitor.see(asked);

            // When - the owner confirms the new list and the machine still asks for ruff
            await visitor.click(button('Spawn it', { exact: false }));
            await visitor.see(content('Paused · The plan goes beyond what you approved: ruff'));
            await visitor.see(button('Continue'));
        });

        // Then - the review allowed one creation and start, with no consent to install ruff
        expect(engine.of('machines.create').map(({ word, input }) => [word, input])).toStrictEqual([
            [{ confirmed: true }, { from: '@spwn/developer', name: 'Lab' }],
        ]);
        expect(engine.of('machines.start').map((one) => one.word)).toStrictEqual([
            { confirmed: true, target: 'lab-2' },
        ]);
        expect(engine.of('machinefile.apply')).toStrictEqual([]);
    });

    test('a guest of a batch offers no Continue before its turn', async () => {
        // Given - two computers made and the first still starting
        const { engine, header } = await spawn('batch', async (visitor) => {
            await visitor.click(button('Lab-2'));
            await visitor.see(content('Waiting for its turn'));
        });

        // Then - one way forward at a time
        expect(engine.of('machines.start')).toHaveLength(1);
        expect(header).not.toContain('Continue');
    });

    test('a batch that stops early gives its made guest a Continue', async () => {
        // Given - the second computer refused
        const { engine, header } = await spawn('batch refused', async (visitor) => {
            await visitor.see(button('Dismiss'));
            await visitor.see(button('Continue'));
        });

        // Then - the first waits for its owner alone
        expect(engine.of('machines.start')).toHaveLength(0);
        expect(header).not.toContain('Waiting');
    });
});
