import { settled } from '@spwn/test/double';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { cleared, mac, removing, runs } from '../../../__tests__/automations/ground.ts';

describe('confirmed', () => {
    afterEach(settled);

    afterAll(cleared);

    test('testARemovalConfirmedByItsLabelTakesTheJobOutAndDeletesItsFile: the job is booted out, then its file removed', async () => {
        // Given - a Mac of five jobs
        const ground = mac();
        const machine = ground.on();

        // When - the backup is removed, its label typed again, then the jobs are listed
        const told = await machine.command(...removing('com.example.backup'));
        const ran = [...runs(machine)];
        const file = join(ground.agents(), 'com.example.backup.plist');
        const [, listed] = await machine.command('automations', 'list', '--on', 'mac', '--all');

        // Then - the job is taken out of the user's domain, its file is gone, and the list no longer says it
        expect(told).toStrictEqual([0, '{"machine":"mac","label":"com.example.backup"}\n', '']);
        expect(ran).toStrictEqual([
            'launchctl list',
            'id -u',
            'launchctl bootout gui/501/com.example.backup',
            'remove: Library/LaunchAgents/com.example.backup.plist',
        ]);
        expect([existsSync(file), listed.includes('com.example.backup')]).toStrictEqual([
            false,
            false,
        ]);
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
        const file = join(ground.agents(), 'com.example.backup.plist');
        expect([exit === 0, answered, refused === '']).toStrictEqual([false, '', false]);
        expect([other === 0, mismatch.startsWith('confirmation.mismatch: ')]).toStrictEqual([
            false,
            true,
        ]);
        expect([machine.ran, existsSync(file)]).toStrictEqual([[], true]);
    });

    test('testARemovalWithNoConfirmationRunsNothing: a removal with no label typed again is refused before anything changes', async () => {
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

        // Then - the name is needed, and the job was only read, for the question to be about that one
        expect([
            exit === 0,
            answered,
            refused.startsWith('confirmation.name-needed: '),
        ]).toStrictEqual([false, '', true]);
        expect(runs(machine)).toStrictEqual(['launchctl list', 'id -u']);
    });
});
