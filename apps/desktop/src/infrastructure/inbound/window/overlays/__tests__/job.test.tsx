import { button, component, content, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { changed } from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { module as machine } from '../../pages/machine/page.tsx';
import { Overlaid } from '../overlaid.tsx';
import { lineOf } from './ended.ts';
import { digest, workstation } from './oneclick.ts';
import { spawn, visited } from './pressed.tsx';

const stopped = { id: 'lab-2', name: 'Previous', state: 'stopped' };

describe('job', () => {
    test('a single choice shows a job and its named tools', async () => {
        // Given - one job in the Library
        const { sheet, list } = await spawn('');

        // Then - preview each step in order without a redundant picker or a guessed measurement
        expect(list).toBe(false);
        expect(sheet).toMatch(/Developer.*Build software\./u);
        expect(sheet).not.toContain('Free memory unknown');
        expect(sheet).toMatch(
            /Download ubuntu.*Create this computer.*2 CPUs.*Start it.*Install 1 tool.*ruff.*Check/u,
        );
    });

    test('one line names the step under way without a button to press', async () => {
        // Given - an engine still starting the approved computer
        const { header, line } = await spawn('held');

        // Then - the header says so once
        expect(header).toBe('LabStarting⋯');
        expect(line).toBe('Start');
    });

    test('one Continue asks for every remaining step in turn', async () => {
        // Given - a setup whose approval can no longer be verified
        const { engine, header } = await spawn('relaunch', async (visitor) => {
            await visitor.click(button('Continue'));
            await visitor.click(button('Start', { exact: false }));
            await visitor.click(button('Apply 1 step', { exact: false }));
            await visitor.click(button('Check now', { exact: false }));
            await visitor.see(button('Open terminal'));
        });

        // Then - each step has its own approval and no second Continue
        expect(engine.of('machines.start')).toHaveLength(1);
        expect(engine.of('machinefile.apply').map((one) => one.input)).toStrictEqual([
            { seen: digest },
        ]);
        expect(engine.of('checks.run')).toHaveLength(1);
        expect(header).toContain('Ready.');
    });

    test('declining a step stops the rest and keeps the way to it', async () => {
        // Given - an owner who starts the computer and then declines its plan
        const { engine, header } = await spawn('relaunch', async (visitor) => {
            await visitor.click(button('Continue'));
            await visitor.click(button('Start', { exact: false }));
            await visitor.see(button('Apply 1 step', { exact: false }));
            await visitor.press('Escape');
            await visitor.see(button('Review the plan…'));
        });

        // Then - nothing follows the refusal
        expect(engine.of('machinefile.apply')).toHaveLength(0);
        expect(engine.of('checks.run')).toHaveLength(0);
        expect(header).toContain('Review the plan…');
    });

    test('a computer that matches its file has no setup to continue', async () => {
        // Given - a guest set up earlier
        const page = await visited('settled');

        // Then - its page offers no setup
        expect(page).not.toContain('Continue setup');
    });

    test('a computer whose file is still being read has no setup to continue', async () => {
        // Given - a guest that runs, and an engine that has not answered for its file
        const page = await visited('unread');

        // Then - its page offers no setup
        expect(page).not.toContain('Continue setup');
    });

    test('one click approves the named tools only on the newly claimed guest', async () => {
        // Given - a local Library job and one sheet
        const { engine, header } = await spawn('');

        // Then - every step reaches the normal transport with its matching approval
        expect(engine.of('machines.create').map(({ word, input }) => [word, input])).toStrictEqual([
            [{ confirmed: true }, { from: '@spwn/developer', name: 'Lab' }],
        ]);
        expect(engine.of('machines.start').map((one) => one.word)).toStrictEqual([
            { confirmed: true, target: 'lab-2' },
        ]);
        expect(
            engine.of('machinefile.apply').map(({ word, input }) => [word, input]),
        ).toStrictEqual([[{ confirmed: true, target: 'lab-2' }, { seen: digest }]]);
        expect(engine.of('checks.run').map((one) => one.input)).toStrictEqual([
            { machine: 'lab-2' },
        ]);
        expect(header).toMatch(/Ready\. Build software\.Open terminal/u);
    });

    test.each([
        'host',
        'other guest',
        'content',
        'replaced',
        'existing',
        'relaunch',
        'create only',
    ])('%s stops before start', async (why) => {
        // Given - a creation without continuing approval
        const { engine, header } = await spawn(why);

        // Then - there is one way back to review
        expect(header).toContain('Continue');
        expect(header).not.toContain('Start machine');
        expect(engine.of('machines.start')).toHaveLength(0);
        expect(engine.of('machinefile.apply')).toHaveLength(0);
        expect(engine.of('checks.run')).toHaveLength(0);
    });

    test.each(['other plan', 'admin', 'root', 'source', 'extra', 'unnamed', 'command', 'removal'])(
        '%s needs a fresh review',
        async (why) => {
            // Given - a plan outside what the owner saw
            const { engine, header } = await spawn(why);

            // Then - starting a guest never approves any later surprise
            expect(engine.of('machines.start')).toHaveLength(1);
            expect(header).toMatch(/Continue|Review the plan…/u);
            expect(engine.of('machinefile.apply')).toHaveLength(0);
            expect(engine.of('checks.run')).toHaveLength(0);
        },
    );

    test.each([
        ['extra', 'open port 8080'],
        ['unnamed', 'other'],
        ['removal', 'install ruff (1.0) with uv for @spwn/ruff'],
    ])('%s names what the sheet did not show', async (why, name) => {
        // Given - a plan that holds more than the sheet
        const { header } = await spawn(why);

        // Then - the sentence says what
        expect(header).toContain(
            `Paused · The plan goes beyond what you approved: ${name}Continue`,
        );
    });

    test.each(['script', 'root', 'command'])(
        'a named tool installed another way (%s) is reviewed and accuses nothing',
        async (why) => {
            // Given - a plan that holds the shown tool alone, by an installer the press does not cover
            const { engine, header } = await spawn(why);

            // Then - the neutral review, and nothing installed
            expect(engine.of('machinefile.apply')).toHaveLength(0);
            expect(header).toContain('Running · Review the installation planReview the plan…');
        },
    );

    test.each(['digest', 'incomplete', 'late change'])(
        '%s after apply stops before checks',
        async (why) => {
            // Given - the engine has taken a matching plan
            const { engine, header } = await spawn(why);

            // Then - only a complete receipt for that plan and the same file can lead to checks
            expect(engine.of('machinefile.apply')).toHaveLength(1);
            expect(engine.of('checks.run')).toHaveLength(0);
            expect(header).toContain('Continue');
        },
    );

    test('the completed steps still name the installed programs when checks only report tests', async () => {
        // Given - the engine returned a receipt and check rows
        let page = '';
        await spawn('only checks', async (visitor) => {
            await visitor.see(button('Open terminal'));
            page = document.querySelector('main')?.textContent ?? '';
        });

        // Then - show what was installed without inferring an install from a test
        expect(page).toContain('Ready');
        expect(page).toContain('Installedruff');
    });

    test('a stopped guest whose file was never read has no setup to continue', async () => {
        // Given - a guest set up earlier or never: the file of one that is stopped is not read
        const page = await visited('expired');

        // Then - its page offers no setup
        expect(page).toContain('Start');
        expect(page).not.toContain('Continue setup');
    });

    test('a guest outlives the creation operation', async () => {
        // Given - a local guest whose installation was cut, and whose file was read as not matched
        const { fleet, engine } = workstation('unfinished');
        globalThis.history.replaceState(null, '', '#/machine/lab-2/overview');
        let page = '';
        await component.render(
            <Overlaid clock={() => 0} fleet={fleet} pages={[machine]} tabs={[]} />,
            async (visitor) => {
                await visitor.see(button('Continue setup'));
                page = document.querySelector('main')?.textContent ?? '';
            },
        );

        // Then - setup can be resumed without automatically starting it
        expect(page).toContain('Continue setup');
        expect(engine.of('machines.start')).toHaveLength(0);
    });

    test('a guest stopped once an installation ended has no setup to continue', async () => {
        // Given - a guest whose installation was cut, before the command installed it whole
        const { fleet, engine } = workstation('unfinished');
        globalThis.history.replaceState(null, '', '#/machine/lab-2/overview');
        let page = '';
        await component.render(
            <Overlaid clock={() => 0} fleet={fleet} pages={[machine]} tabs={[]} />,
            async (visitor) => {
                await visitor.see(button('Continue setup'));

                // When - the installation ends well, and the guest is stopped before its file is read again
                const lines = [lineOf('cut'), lineOf('done', 5)];
                await changed(engine, 'journal.show', { answer: { damaged: [], lines } });
                await changed(engine, 'machines.list', { answer: { machines: [stopped] } });
                await visitor.see(button('Start'));
                await visitor.gone(button('Continue setup'));
                page = document.querySelector('main')?.textContent ?? '';
            },
        );

        // Then - its usual page
        expect(page).toContain('Previous');
    });

    test('a file read late says nothing of a setup that ended well', async () => {
        // Given - a guest that runs, whose file is read as not matched after its installation ended well
        const { fleet, engine } = workstation('installed');
        globalThis.history.replaceState(null, '', '#/machine/lab-2/overview');
        let page = '';
        await component.render(
            <Overlaid clock={() => 0} fleet={fleet} pages={[machine]} tabs={[]} />,
            async (visitor) => {
                await visitor.see(heading('Previous'));
                const files = [{ file: '@spwn/developer', source: '@spwn', matches: false }];
                const lines = [lineOf('done')];
                await changed(engine, 'journal.show', { answer: { damaged: [], lines } });
                await changed(engine, 'machinefile.list', { answer: { machine: 'lab-2', files } });

                // When - it is stopped at once
                await changed(engine, 'machines.list', { answer: { machines: [stopped] } });
                await visitor.see(button('Start'));
                page = document.querySelector('main')?.textContent ?? '';
            },
        );

        // Then - its usual page
        expect(page).not.toContain('Continue setup');
    });

    test('a setup that was cut keeps its button in a window opened after', async () => {
        // Given - a stopped guest, whose file nobody can read, and a Journal that tells its cut installation
        const { fleet } = workstation('cut');
        globalThis.history.replaceState(null, '', '#/machine/lab-2/overview');
        let page = '';
        await component.render(
            <Overlaid clock={() => 0} fleet={fleet} pages={[machine]} tabs={[]} />,
            async (visitor) => {
                await visitor.see(button('Continue setup'));
                page = document.querySelector('main')?.textContent ?? '';
            },
        );

        // Then - the way back into it
        expect(page).toContain('Continue setup');
    });

    test('a stopped guest that follows no Machinefile has no setup to continue', async () => {
        // Given - a cut installation in its Journal, on a guest that follows no file since
        const { engine, fleet } = workstation('fileless');
        globalThis.history.replaceState(null, '', '#/machine/lab-2/overview');
        let page = '';
        await component.render(
            <Overlaid clock={() => 0} fleet={fleet} pages={[machine]} tabs={[]} />,
            async (visitor) => {
                await visitor.see(heading('Previous'));
                page = document.querySelector('main')?.textContent ?? '';
            },
        );

        // Then - the engine is asked once what it follows, and nothing is offered
        expect(engine.of('machinefile.list')).toHaveLength(1);
        expect(page).not.toContain('Continue setup');
    });

    test('a guest stopped before its check is asked no check', async () => {
        // Given - a setup installed step by step, its check asked
        let page = '';
        const { engine } = await spawn('relaunch', async (visitor, simulated) => {
            await visitor.click(button('Continue'));
            await visitor.click(button('Start', { exact: false }));
            await visitor.click(button('Apply 1 step', { exact: false }));
            await visitor.see(button('Check now', { exact: false }));

            // When - the command stops the guest
            await changed(simulated.engine, 'machines.list', { answer: { machines: [stopped] } });
            await visitor.gone(button('Check now', { exact: false }));
            await visitor.see(button('Start'));
            page = document.querySelector('main')?.textContent ?? '';
        });

        // Then - its usual page, and nothing checked
        expect(engine.of('checks.run')).toHaveLength(0);
        expect(page).not.toMatch(/Checks remain|Continue/u);
    });

    test('a guest this window set up, then stopped, has its usual page', async () => {
        // Given - a setup that ended ready
        let page = '';
        await spawn('', async (visitor, { engine }) => {
            await visitor.see(button('Open terminal'));

            // When - the command stops the guest
            await changed(engine, 'machines.list', { answer: { machines: [stopped] } });
            await visitor.see(button('Start'));
            page = document.querySelector('main')?.textContent ?? '';
        });

        // Then - nothing of a setup that ended
        expect(page).not.toMatch(/Continue|setup/u);
    });

    test('an unread job names the missing preview before creation', async () => {
        // Given - the engine cannot supply the tool names
        const { engine, sheet } = await spawn('unread');

        // Then - only the creation is requested
        expect(sheet).toContain('cannot verify');
        expect(engine.of('machines.create')).toHaveLength(1);
        expect(engine.of('machines.start')).toHaveLength(0);
    });

    test('a check without an answer leaves a retry instead of Ready', async () => {
        // Given - a successful run whose checks were unread
        const { header } = await spawn('unverified');

        // Then - no green verdict
        expect(header).toContain('1 check not read');
        expect(header).toContain('Continue');
        expect(header).not.toContain('Ready');
    });

    test.each(['packs', 'packs met'])('%s wait for the promised review', async (why) => {
        // Given - a job with a pack Spwn cannot list, its plan long or already down to the named tools
        const { engine, header } = await spawn(why);

        // Then - one press creates and starts, and accuses nothing
        expect(engine.of('machines.create')).toHaveLength(1);
        expect(engine.of('machines.start')).toHaveLength(1);
        expect(engine.of('machinefile.apply')).toHaveLength(0);
        expect(engine.of('checks.run')).toHaveLength(0);
        expect(header).toContain('Running · Review the installation planReview the plan…');
    });

    test('nothing left to install goes straight to checks', async () => {
        // Given - the image already holds the program
        const { engine } = await spawn('empty', async (visitor) => {
            await visitor.see(content('Ready. Build software.'));
            await visitor.see(button('Open terminal'));
        });

        // Then - the chosen job is ready after checking Lab without requesting an installation
        expect(engine.of('machines.create').map(({ word, input }) => [word, input])).toStrictEqual([
            [{ confirmed: true }, { from: '@spwn/developer', name: 'Lab' }],
        ]);
        expect(engine.of('machinefile.apply')).toStrictEqual([]);
        expect(engine.of('checks.run').map(({ word, input }) => [word, input])).toStrictEqual([
            [{}, { machine: 'lab-2' }],
        ]);
    });
});
