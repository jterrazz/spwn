import { background, conformances, newMachine } from '@spwn/core/engine/extensiontest';
import type { Ask, Document } from '@spwn/core/extension';
import { existsSync, lstatSync, renameSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

import { notYours, outside, remove } from '../../contract/automations.ts';
import { automations } from '../../extension.ts';
import { cleared, mac, plist, runs } from '../__setup__/ground.ts';

function drawn(answer: string): Document {
    const blocks = automations().pages?.[0]?.blocks;
    if (blocks === undefined) {
        throw new Error('the extension draws no page of blocks');
    }
    return blocks(answer);
}

// value: the removals a document offers: the asks of every row's cell that makes `automations.remove`.
function removals(document: Document): readonly Ask[] {
    return document.blocks.flatMap((block) =>
        block.kind === 'table'
            ? block.rows.flatMap((row) =>
                  row.flatMap((cell) =>
                      cell.kind === 'action' &&
                      cell.action?.kind === 'call' &&
                      cell.action.call === remove.name
                          ? [cell.action]
                          : [],
                  ),
              )
            : [],
    );
}

async function said(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
        return 'answered';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('automations', () => {
    afterEach(() => {
        cleared();
    });

    test('testTheExtensionConformsToTheAPI: every concept of the API the extension gives holds', async () => {
        // Given - the extension
        const e = automations();

        // When - each concept of the API is judged
        const refused: string[] = [];
        for (const [name, refusals] of conformances(e)) {
            refused.push(...(await refusals()).map((one) => `${name}: ${one}`));
        }

        // Then - none refuses it
        expect(refused).toStrictEqual([]);
    });

    test('testTheListSaysTheFailingAndTheOrphansAndFoldsTheRest: the failing and the orphans are said whole, the rest folded', async () => {
        // Given - a Mac of five jobs
        const machine = mac().on();

        // When - its automations are listed
        const told = await machine.command('automations', 'list', '--on', 'mac');

        // Then - the failing and the orphan are said whole, read by `launchctl list` alone, the rest folded
        expect(told).toStrictEqual([
            0,
            '{"machine":"mac","automations":[{"label":"com.example.sync","group":"failing","app":"","run":"waiting","pid":0,"exit":78},{"label":"com.example.gone","group":"orphan","app":"","run":"waiting","pid":0,"exit":0}],"folded":[{"group":"spwn","jobs":1},{"group":"known","jobs":1},{"group":"unknown","jobs":1}]}\n',
            '',
        ]);
        expect(runs(machine)).toStrictEqual(['launchctl list']);
    });

    test('testAllUnfoldsEveryGroup: `--all` says every group, each by label', async () => {
        // Given - a Mac of five jobs
        const machine = mac().on();

        // When - all its automations are listed
        const told = await machine.command('automations', 'list', '--on', 'mac', '--all');

        // Then - failing, orphans, Spwn's own, the known apps' with their app and the unknown are said
        expect(told).toStrictEqual([
            0,
            '{"machine":"mac","automations":[{"label":"com.example.sync","group":"failing","app":"","run":"waiting","pid":0,"exit":78},{"label":"com.example.gone","group":"orphan","app":"","run":"waiting","pid":0,"exit":0},{"label":"sh.spwn.next","group":"spwn","app":"","run":"running","pid":812,"exit":0},{"label":"com.google.keystone.agent","group":"known","app":"Google Updater","run":"waiting","pid":0,"exit":0},{"label":"com.example.backup","group":"unknown","app":"","run":"waiting","pid":0,"exit":0}],"folded":[]}\n',
            '',
        ]);
    });

    test("testARowsRemoveIsMadeOnItsJob: a row's removal targets its label and names its machine", () => {
        // Given - the answer of a list of one failing job
        const answer =
            '{"machine":"mac","automations":[{"label":"com.example.sync","group":"failing","app":"","run":"waiting","pid":0,"exit":78}],"folded":[]}';

        // When - the page is drawn
        const made = removals(drawn(answer));

        // Then - its one removal is made on the job, the machine an argument beside it
        expect(made.map((one) => [one.target, one.arguments])).toStrictEqual([
            ['com.example.sync', { machine: 'mac' }],
        ]);
    });

    test('testAMachineWithNoJobManagerIsRefused: a machine whose shell has no `launchctl` is refused', async () => {
        // Given - a machine that answers no command
        const machine = newMachine('box', automations());

        // When - its automations are listed
        const [exit, , refused] = await machine.command('automations', 'list', '--on', 'box');

        // Then - it has no job manager of a Mac
        expect([exit, refused]).toStrictEqual([2, 'automations.no-job-manager: box']);
    });

    test('testARemovalConfirmedByItsLabelTakesTheJobOutAndDeletesItsFile: the job is booted out, then its file removed', async () => {
        // Given - a Mac of five jobs
        const ground = mac();
        const machine = ground.on();

        // When - the backup is removed, its label typed again, then the jobs are listed
        const told = await machine.command(
            'automations',
            'remove',
            '--on',
            'mac',
            'com.example.backup',
            '--confirm',
            'com.example.backup',
        );
        const ran = [...runs(machine)];
        const [, listed] = await machine.command('automations', 'list', '--on', 'mac', '--all');

        // Then - the job is taken out of the user's domain, its file is gone, and the list no longer says it
        expect(told).toStrictEqual([0, '{"machine":"mac","label":"com.example.backup"}\n', '']);
        expect(ran).toStrictEqual([
            'launchctl list',
            'id -u',
            'launchctl bootout gui/501/com.example.backup',
            'remove: Library/LaunchAgents/com.example.backup.plist',
        ]);
        expect(
            existsSync(join(ground.home, 'Library', 'LaunchAgents', 'com.example.backup.plist')),
        ).toBe(false);
        expect(listed).not.toContain('com.example.backup');
    });

    test('testYesAloneRemovesNothing: a removal asks its label typed again, and `--yes` alone runs nothing', async () => {
        // Given - a Mac of five jobs
        const ground = mac();
        const machine = ground.on();

        // When - the backup is removed with a yes alone, then with another label typed
        const [exit, answered, refused] = await machine.command(
            'automations',
            'remove',
            '--on',
            'mac',
            'com.example.backup',
            '--yes',
        );
        const [other, , mismatch] = await machine.command(
            'automations',
            'remove',
            '--on',
            'mac',
            'com.example.backup',
            '--confirm',
            'com.example.sync',
        );

        // Then - both are refused, nothing ran, and the file stays
        expect([exit === 0, answered, refused === '']).toStrictEqual([false, '', false]);
        expect([other === 0, mismatch.startsWith('confirmation.mismatch: ')]).toStrictEqual([
            false,
            true,
        ]);
        expect(machine.ran).toStrictEqual([]);
        expect(
            existsSync(join(ground.home, 'Library', 'LaunchAgents', 'com.example.backup.plist')),
        ).toBe(true);
    });

    test('testARemovalWithNoConfirmationRunsNothing: a removal with no label typed again is refused before anything runs', async () => {
        // Given - a Mac of five jobs
        const machine = mac().on();

        // When - the backup is removed with no confirmation
        const [exit, answered, refused] = await machine.command(
            'automations',
            'remove',
            '--on',
            'mac',
            'com.example.backup',
        );

        // Then - the name is needed, and nothing ran
        expect([exit === 0, answered, refused.startsWith('confirmation.name-needed: ')]).toStrictEqual(
            [false, '', true],
        );
        expect(machine.ran).toStrictEqual([]);
    });

    test.each([
        ['a job of every user', 'com.vendor.agent', 'system.no-file'],
        ['a linked folder', 'com.example.backup', 'system.link'],
        ['a file that is not there', 'com.example.sync', 'system.no-file'],
    ])(
        "testAFileOutsideTheUsersJobsIsRefusedAndStays: %s is refused after the door's read, and stays",
        async (name, label, cause) => {
            // Given - a Mac whose job manager also holds a job of every user, its file outside the user's home
            const ground = mac();
            ground.jobs['com.vendor.agent'] = { exit: 0, pid: 0 };
            let stays = '';
            if (name === 'a job of every user') {
                stays = join(ground.root, 'Library', 'LaunchAgents', 'com.vendor.agent.plist');
                ground.lay(stays, plist('/Library/Vendor/agent'));
            }
            const machine = ground.on();
            if (name === 'a linked folder') {
                await machine.run(background(), 'true');
                machine.ran.splice(0);
                const elsewhere = join(ground.root, 'elsewhere');
                renameSync(join(ground.home, 'Library', 'LaunchAgents'), elsewhere);
                symlinkSync(elsewhere, join(ground.home, 'Library', 'LaunchAgents'));
                stays = join(elsewhere, 'com.example.backup.plist');
            }

            // When - the job is removed, its label typed again, then the jobs are listed
            const [exit, , refused] = await machine.command(
                'automations',
                'remove',
                '--on',
                'mac',
                label,
                '--confirm',
                label,
            );
            const ran = [...runs(machine)];
            const [, listed] = await machine.command('automations', 'list', '--on', 'mac', '--all');

            // Then - it is refused as outside the user's jobs, nothing but the list ran, its file stays, and it is listed
            expect([exit, refused.startsWith(`automations.outside: mac: ${label}: ${cause}`)]).toStrictEqual(
                [2, true],
            );
            expect(ran).toStrictEqual(['launchctl list']);
            expect(stays === '' || lstatSync(stays).isFile()).toBe(true);
            expect(listed).toContain(`"label":"${label}"`);
            expect(outside.repair).toContain(
                '`sudo launchctl bootout gui/$(id -u)/<label>`, then `sudo rm /Library/LaunchAgents/<label>.plist`',
            );
        },
    );

    test('testALabelThatWouldClimbDeletesNothing: a listed label that would climb out of the jobs is refused', async () => {
        // Given - a Mac whose job manager lists a label that climbs
        const ground = mac();
        ground.jobs['../../.zshrc'] = { exit: 0, pid: 0 };
        const machine = ground.on();

        // When - it is removed, its label typed again
        const [exit, , refused] = await machine.command(
            'automations',
            'remove',
            '--on',
            'mac',
            '../../.zshrc',
            '--confirm',
            '../../.zshrc',
        );

        // Then - it is refused as outside, and nothing but the list ran
        expect([exit === 0, refused.startsWith('automations.outside: mac')]).toStrictEqual([
            false,
            true,
        ]);
        expect(runs(machine)).toStrictEqual(['launchctl list']);
    });

    test('testAMachineWithNoDoorDeletesNothing: a machine the engine holds no door to removes nothing and judges no orphan', async () => {
        // Given - a Mac of five jobs whose files the engine holds no door to
        const machine = newMachine('mac', automations()).on(mac().system());

        // When - the backup is removed, then the jobs are listed
        const [exit, , refused] = await machine.command(
            'automations',
            'remove',
            '--on',
            'mac',
            'com.example.backup',
            '--confirm',
            'com.example.backup',
        );
        const [, listed] = await machine.command('automations', 'list', '--on', 'mac');

        // Then - it is refused before anything is stopped, and no orphan is judged
        expect([
            exit,
            refused.startsWith('automations.outside: mac: com.example.backup: system.no-door: mac'),
        ]).toStrictEqual([2, true]);
        expect(listed).not.toContain('"orphan"');
    });

    test('testAnAutomationNeverReachesRoot: a job of the whole system is refused with the line to type, and root is never granted', async () => {
        // Given - a Mac of five jobs
        const machine = mac().on();

        // When - a job the user's domain does not hold is removed, then a plan of root is asked
        const told = await machine.command(
            'automations',
            'remove',
            '--on',
            'mac',
            'com.apple.system-wide',
            '--confirm',
            'com.apple.system-wide',
        );
        const ran = [...runs(machine)];
        const rooted = await said(machine.root(background(), 'bootout'));

        // Then - it is not the user's, only the list ran, and root is not granted
        expect(told).toStrictEqual([2, '', 'automations.not-yours: mac: com.apple.system-wide']);
        expect(notYours.repair).toContain(
            'run it yourself in a terminal: `sudo launchctl bootout system/<label>`',
        );
        expect(ran).toStrictEqual(['launchctl list']);
        expect(rooted).toBe('extension.not-granted: automations: run-as-root');
    });

    test("testSpwnsOwnJobIsNeverRemovedFromHere: Spwn's own job is refused before anything runs", async () => {
        // Given - a Mac of five jobs
        const machine = mac().on();

        // When - Spwn's own job is removed, its label typed again
        const told = await machine.command(
            'automations',
            'remove',
            '--on',
            'mac',
            'sh.spwn.next',
            '--confirm',
            'sh.spwn.next',
        );

        // Then - it is Spwn's own, and nothing ran
        expect(told).toStrictEqual([2, '', 'automations.spwns-own: sh.spwn.next']);
        expect(machine.ran).toStrictEqual([]);
    });

    test("testThePageOffersRemovalForEveryJobItSaysButSpwnsOwn: one table, a removal for every job but Spwn's own, the folded groups beside", async () => {
        // Given - the list of every job of a Mac, and the list that folds
        const machine = mac().on();
        const [, all] = await machine.command('automations', 'list', '--on', 'mac', '--all');
        const [, folded] = await machine.command('automations', 'list', '--on', 'mac');

        // When - the page is drawn of each
        const whole = drawn(all);
        const made = removals(whole);
        const aside = JSON.stringify(drawn(folded));

        // Then - four removals are offered, none of Spwn's own, each asking the label typed, and the folded groups said
        expect(made.map((one) => one.target)).toStrictEqual([
            'com.example.sync',
            'com.example.gone',
            'com.google.keystone.agent',
            'com.example.backup',
        ]);
        expect(made.every((one) => one.asks.kind === 'name' && one.asks.input === 'label')).toBe(
            true,
        );
        expect(aside).toContain('2 on mac · folded: 1 spwn, 1 known, 1 unknown');
    });
});
