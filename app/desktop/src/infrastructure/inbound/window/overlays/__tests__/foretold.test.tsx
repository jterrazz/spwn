import { button, content, dialog, within } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { textOf } from '../../../../outbound/engine/fleet/asked.ts';
import { difference, seenDigest } from './foreseen.ts';
import { digest } from './oneclick.ts';
import { spawn } from './pressed.tsx';

// value: the sentence in the sheet itself. The window also speaks it to a screen reader.
const told = within(dialog('Developer'), content('Check the steps again', { exact: false }));

describe('foretold', () => {
    test('one press covers a job with a pack and a script once the engine foresees them', async () => {
        // Given - an engine that says every step before the computer exists
        const { engine, header, sheet } = await spawn('foreseen');

        // Then - the sheet holds nothing back, and the plan the engine compared is the one applied
        expect(sheet).toMatch(/Install 2 tools.*ruff · setup.*One click covers this list/u);
        expect(sheet).toMatch(
            /administrator rights inside the new computer.*what the image already holds/u,
        );
        expect(header).toContain('Ready');
        expect(engine.of('machinefile.covered')).toHaveLength(1);
        expect(engine.of('machinefile.apply').map((one) => one.input)).toStrictEqual([
            { seen: digest },
        ]);
    });

    test('the creation carries the digest on screen and a word of its own', async () => {
        // Given - one press
        const { engine } = await spawn('foreseen');
        const [made] = engine.of('machines.create');
        const [asked] = engine.of('machinefile.covered');

        // Then - the comparison names that very press
        expect(made?.input).toMatchObject({ from: '@spwn/developer', preview: seenDigest });
        expect(made?.input).not.toHaveProperty('image');
        expect(textOf(made?.input, 'press')).toMatch(/^[a-f0-9]{32}$/u);
        expect(asked?.input).toStrictEqual({
            machine: 'lab-2',
            press: textOf(made?.input, 'press'),
            preview: seenDigest,
        });
    });

    test('a plan that is not the one shown installs nothing and says what differs', async () => {
        // Given - a real plan with another command
        let [page, tree] = ['', ''];
        const { engine } = await spawn('foreseen moved', async (visitor) => {
            await visitor.see(button('Review the change…'));
            page = document.querySelector('main')?.textContent ?? '';
            tree = document.querySelector('.ni.child')?.textContent ?? '';
            await visitor.click(button('Review the change…'));
            await visitor.see(button('Apply 3 steps', { exact: false }));
        });

        // Then - the owner is asked, with the engine's own sentence
        expect(page).toContain('Paused · The plan is not the one you saw');
        expect(page).toContain('would be set up another way. Nothing was installed.');
        expect(page).toContain(difference);
        expect(tree).toContain('Waits for you');
        expect(engine.of('machinefile.apply')).toHaveLength(0);
    });

    test('a creation the engine never showed makes nothing and gives the list again', async () => {
        // Given - an engine that no longer holds the preview on screen
        let said = '';
        const { engine } = await spawn('foreseen stale', async (visitor) => {
            await visitor.see(told);
            said = document.querySelector('.spw')?.textContent ?? '';
            await visitor.click(button('Spawn it', { exact: false }));
            await visitor.see(button('Open terminal'));
        });
        const words = engine.of('machines.create').map((one) => textOf(one.input, 'press'));

        // Then - the owner presses again, with a new word
        expect(said).toContain('Install 2 tools');
        expect(new Set(words).size).toBe(2);
    });

    test('a script nobody could read before the press waits for a review', async () => {
        // Given - a preview that leaves a script unread
        const { engine, sheet } = await spawn('foreseen open');

        // Then - the sheet says so, and the press ties and installs nothing
        expect(sheet).toMatch(/You then review the rest:.*Install 2 tools.*serves/u);
        expect(engine.of('machines.create')[0]?.input).not.toHaveProperty('preview');
        expect(engine.of('machinefile.covered')).toHaveLength(0);
        expect(engine.of('machinefile.apply')).toHaveLength(0);
    });
});
