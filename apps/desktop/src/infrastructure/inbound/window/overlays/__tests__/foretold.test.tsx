import { button, content, dialog, within } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { textOf } from '../../../../outbound/engine/fleet/asked.ts';
import { difference, seenDigest } from './foreseen.ts';
import { digest } from './oneclick.ts';
import { spawn } from './pressed.tsx';
import { listed } from './refusing.ts';

// value: the sentence in the sheet itself. The window also speaks it to a screen reader.
const told = within(dialog('New machine'), content('Check the steps again', { exact: false }));

describe('foretold', () => {
    test('one press covers a job with a pack and a script once the engine foresees them', async () => {
        // Given - an engine that says every step before the computer exists
        const { engine, header, sheet } = await spawn('foreseen');

        // Then - the sheet holds nothing back, and the plan the engine compared is the one applied
        expect(sheet).toMatch(/Install 2 tools.*ruff · setup.*One click covers this list/u);
        expect(sheet).toMatch(
            /administrator rights inside the new computer.*what the image already holds/su,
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

    test('what differs is asked as a first review, after a wait said on the page itself', async () => {
        // Given - an owner who continues while the list of software still comes
        let [waiting, notices, asked, page] = ['', -1, '', ''];
        await spawn('foreseen moved coming', async (visitor, { time }) => {
            await visitor.click(button('Review the change…'));
            await visitor.see(content("Now: Downloading Ubuntu's list of software"));
            waiting = document.querySelector('main')?.textContent ?? '';
            notices = document.querySelectorAll('.notices').length;
            listed.add('lab-2');
            time.pass(1000);
            await visitor.see(button('Apply 3 steps', { exact: false }));
            listed.clear();
            asked = document.querySelector('[role=alertdialog]')?.textContent ?? '';
            page = document.querySelector('main')?.textContent ?? '';
        });

        // Then - one place to look at, then the page as it was under the question
        expect(waiting).toMatch(/Preparing the installation.*This can take several minutes/u);
        expect(notices).toBe(0);
        expect(asked).toContain('Apply its Machinefile to Lab?');
        expect(asked).toContain('Marked steps need administrator rights inside Lab');
        expect(page).toContain('Something changed');
    });

    test('only what a stopped installation left is called the rest', async () => {
        // Given - an installation that stops, and an owner who continues
        let [page, asked] = ['', ''];
        await spawn('foreseen stopped', async (visitor) => {
            await visitor.click(button('Continue'));
            await visitor.see(button('Apply 3 steps', { exact: false }));
            page = document.querySelector('main')?.textContent ?? '';
            asked = document.querySelector('[role=alertdialog]')?.textContent ?? '';
        });

        // Then - the page says what stays, and the question names the computer
        expect(page).toContain('What was already installed stays.');
        expect(asked).toContain('Install the rest on Lab?');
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

    test('a preview that no longer covers the work makes nothing even if its digest is unchanged', async () => {
        // Given - the engine withdrew permission for one press while the sheet was open
        const { engine } = await spawn('foreseen withdrawn', async (visitor) => {
            await visitor.see(told);
        });

        // Then - the owner has another chance to read the work before any machine is created
        expect(engine.of('machines.create')).toHaveLength(0);
    });

    test('a preview that moved between the sheet and the press makes nothing', async () => {
        // Given - the same file, whose preview has another digest when it is read at the press
        let made = 0;
        const { engine } = await spawn('foreseen later', async (visitor, simulated) => {
            await visitor.see(told);
            made = simulated.engine.of('machines.create').length;
            await visitor.click(button('Spawn it', { exact: false }));
            await visitor.see(button('Open terminal'));
        });

        // Then - only the list read again is pressed
        expect(made).toBe(0);
        expect(
            engine.of('machines.create').map((one) => textOf(one.input, 'preview')),
        ).toStrictEqual(['sha256:later']);
    });

    test('an image the owner types is created with no preview, and reviewed', async () => {
        // Given - an image typed over the one the preview was read for
        const { engine, typed } = await spawn('foreseen image');
        const [made] = engine.of('machines.create');

        // Then - the sheet promises a review, and the computer is tied to nothing it was not shown
        expect(typed).toContain('You then review the rest');
        expect(made?.input).toMatchObject({ image: 'debian' });
        expect(made?.input).not.toHaveProperty('preview');
        expect(made?.input).not.toHaveProperty('press');
        expect(engine.of('machinefile.apply')).toHaveLength(0);
    });

    test('two computers of one press have a word each', async () => {
        // Given - a job previewed once and spawned twice
        const { engine } = await spawn('batch foreseen', async (visitor) => {
            await visitor.see(content('Starting'));
        });
        const words = engine.of('machines.create').map((one) => textOf(one.input, 'press') ?? '');

        // Then - no word presses twice
        expect(words).toHaveLength(2);
        expect(new Set(words).size).toBe(2);
        expect(words.filter((one) => /^[a-f0-9]{32}$/u.test(one))).toHaveLength(2);
    });

    test('a script nobody could read before the press waits for a review', async () => {
        // Given - a preview that leaves a script unread
        let page = '';
        const { engine, sheet } = await spawn('foreseen open', async (visitor) => {
            await visitor.see(button('Review the plan…'));
            page = document.querySelector('main')?.textContent ?? '';
        });

        // Then - the sheet says so, and the press ties and installs nothing
        expect(sheet).toMatch(
            /You then review the rest:.*Install 2 tools.*Runs a script from tools\.example.*Details.*serves/su,
        );
        expect(page).toContain('could be read only once the computer was running');
        expect(engine.of('machines.create')[0]?.input).not.toHaveProperty('preview');
        expect(engine.of('machinefile.covered')).toHaveLength(0);
        expect(engine.of('machinefile.apply')).toHaveLength(0);
    });

    test('what the sheet names is what the press that is sent gives', async () => {
        // Given - a preview that lets the computer act on others
        const { engine, sheet } = await spawn('foreseen gives');
        const [made] = engine.of('machines.create');

        // Then - the press carries the very preview it was named from
        expect(sheet).toMatch(
            /Given as soon as you spawn it.*create machines, and start, stop or delete the ones it made/su,
        );
        expect(textOf(made?.input, 'preview')).toBe(seenDigest);
    });

    test('a file edited before the press gives nothing its sheet did not name', async () => {
        // Given - a file that gives nothing, then lets its computers act on others
        let [made, named] = [-1, ''];
        const { engine, sheet } = await spawn(
            'foreseen gives later',
            async (visitor, simulated) => {
                await visitor.see(told);
                made = simulated.engine.of('machines.create').length;
                named = document.querySelector('.spw')?.textContent ?? '';
                await visitor.click(button('Spawn it', { exact: false }));
                await visitor.see(button('Open terminal'));
            },
        );
        const previews = engine.of('machines.create').map((one) => textOf(one.input, 'preview'));

        // Then - nothing is made before the sheet says it, and only what it then says is pressed
        expect(sheet).not.toContain('May run commands');
        expect(made).toBe(0);
        expect(named).toContain('create machines, and start, stop or delete the ones it made');
        expect(previews).toStrictEqual(['sha256:later']);
    });

    test('what a press cannot cover is said to come after the review', async () => {
        // Given - the same gift beside a script nobody could read, then beside an image that was typed
        const { engine, sheet } = await spawn('foreseen open gives');

        // Then - the sheet says when, and the press gives nothing
        expect(sheet).toMatch(/Given once you review and apply the file.*May run commands/su);
        expect(sheet).not.toContain('Given as soon as you spawn it');
        expect(engine.of('machines.create')[0]?.input).not.toHaveProperty('press');
    });

    test('a gift the window cannot read is never given by the press', async () => {
        // Given - a step that gives a scope with no name
        const { engine } = await spawn('foreseen gives unread');
        const [made] = engine.of('machines.create');

        // Then - the computer is made, and its file waits for a review
        expect(made?.input).not.toHaveProperty('preview');
        expect(made?.input).not.toHaveProperty('press');
        expect(engine.of('machinefile.apply')).toHaveLength(0);
    });
});
