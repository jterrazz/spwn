import { button, component, content, field, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { module as library } from '../../pages/library/page.tsx';
import { module as machine } from '../../pages/machine/page.tsx';
import { Overlaid } from '../overlaid.tsx';
import { digest, workstation } from './oneclick.ts';

type Visitor = Parameters<NonNullable<Parameters<typeof component.render>[1]>>[0];

async function visited(fault: string) {
    const { fleet } = workstation(fault);
    globalThis.history.replaceState(null, '', '#/machine/lab-2/overview');
    let page = '';
    await component.render(
        <Overlaid clock={() => 0} fleet={fleet} pages={[machine]} tabs={[]} />,
        async (visitor) => {
            await visitor.see(heading('Previous'));
            page = document.querySelector('main')?.textContent ?? '';
        },
    );
    return page;
}

async function spawn(fault: string, then?: (visitor: Visitor) => Promise<void>) {
    const { fleet, engine } = workstation(fault);
    globalThis.history.replaceState(null, '', '#/library/gallery');
    let header = '';
    let sheet = '';
    let list = false;
    let line: null | string | undefined;
    await component.render(
        <Overlaid clock={() => 0} fleet={fleet} pages={[library, machine]} tabs={[]} />,
        async (visitor) => {
            await visitor.hover(content('Build software.'));
            await visitor.click(button('Spawn'));
            await visitor.fill(field('Name', { exact: false }), 'Lab');
            sheet = document.querySelector('.spw')?.textContent ?? '';
            list = Boolean(document.querySelector('.spw .lst'));
            if (fault === 'create only') {
                await visitor.click(content('Details'));
                await visitor.click(button('Create only'));
            } else if (fault === 'unread') {
                await visitor.click(button('Create only'));
            } else {
                await visitor.click(button('Spawn it', { exact: false }));
            }
            await then?.(visitor);
            line = document
                .querySelector('main [role=progressbar]')
                ?.getAttribute('aria-valuetext');
            header = document.querySelector('main .setup-overview > header')?.textContent ?? '';
        },
    );
    return { engine, header, line, sheet, list };
}

describe('job', () => {
    test('a single choice shows a job and its named tools', async () => {
        // Given - one job in the Library
        const { sheet, list } = await spawn('');

        // Then - preview each step in order without a redundant picker or a guessed measurement
        expect(list).toBe(false);
        expect(sheet).toContain('Developer');
        expect(sheet).toContain('Build software.');
        expect(sheet).toContain('ruff');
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
        });

        // Then - each step has its own approval and no second Continue
        expect(engine.of('machines.start')).toHaveLength(1);
        expect(engine.of('machinefile.apply').map((one) => one.input)).toStrictEqual([
            { seen: digest },
        ]);
        expect(engine.of('checks.run')).toHaveLength(1);
        expect(header).toContain('Ready · Installed ruff');
    });

    test('declining a step stops the rest and keeps Continue', async () => {
        // Given - an owner who starts the computer and then declines its plan
        const { engine, header } = await spawn('relaunch', async (visitor) => {
            await visitor.click(button('Continue'));
            await visitor.click(button('Start', { exact: false }));
            await visitor.see(button('Apply 1 step', { exact: false }));
            await visitor.press('Escape');
            await visitor.see(button('Continue'));
        });

        // Then - nothing follows the refusal
        expect(engine.of('machinefile.apply')).toHaveLength(0);
        expect(engine.of('checks.run')).toHaveLength(0);
        expect(header).toContain('Continue');
    });

    test('a computer that matches its file has no setup to continue', async () => {
        // Given - a guest set up earlier
        const page = await visited('settled');

        // Then - its page offers no setup
        expect(page).not.toContain('Continue setup');
    });

    test('one click approves the named tools only on the newly claimed guest', async () => {
        // Given - a local Library job and one sheet
        const { engine, header } = await spawn('');

        // Then - every step reaches the normal transport with its matching approval
        expect(engine.of('machines.create')).toHaveLength(1);
        expect(engine.of('machines.start').map((one) => one.word)).toStrictEqual([
            { confirmed: true, target: 'lab-2' },
        ]);
        expect(
            engine.of('machinefile.apply').map(({ word, input }) => [word, input]),
        ).toStrictEqual([[{ confirmed: true, target: 'lab-2' }, { seen: digest }]]);
        expect(engine.of('checks.run').map((one) => one.input)).toStrictEqual([
            { machine: 'lab-2' },
        ]);
        expect(header).toContain('Ready · Installed ruffOpen terminal');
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
            expect(header).toContain('Continue');
            expect(engine.of('machinefile.apply')).toHaveLength(0);
            expect(engine.of('checks.run')).toHaveLength(0);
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
        const { header } = await spawn('only checks');

        // Then - show what was installed without inferring an install from a test
        expect(header).toContain('Ready');
        expect(header).toContain('ruff');
    });

    test('a guest outlives the creation operation', async () => {
        // Given - a local guest with no recent operation
        const { fleet, engine } = workstation('expired');
        globalThis.history.replaceState(null, '', '#/machine/lab-2/overview');
        let page = '';
        await component.render(
            <Overlaid clock={() => 0} fleet={fleet} pages={[machine]} tabs={[]} />,
            async (visitor) => {
                await visitor.see(heading('Previous'));
                page = document.querySelector('main')?.textContent ?? '';
            },
        );

        // Then - setup can be resumed without automatically starting it
        expect(page).toContain('Continue setup');
        expect(engine.of('machines.start')).toHaveLength(0);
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
        expect(header).toContain('1 not read');
        expect(header).toContain('Continue');
        expect(header).not.toContain('Ready');
    });

    test('nothing left to install goes straight to checks', async () => {
        // Given - the image already holds the program
        const { engine } = await spawn('empty');

        // Then - an empty plan never sends an approval
        expect(engine.of('machinefile.apply')).toHaveLength(0);
        expect(engine.of('checks.run')).toHaveLength(1);
    });
});
