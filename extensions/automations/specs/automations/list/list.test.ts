import { newMachine } from '@spwn/core/engine/extensiontest';
import { systemOf } from '@spwn/core/engine/extensiontest/systems';
import { defineSystem, settled, ubuntu } from '@spwn/test/double';

import { automations } from '../../../extension.ts';
import { cleared, mac, runs } from '../__setup__/ground.ts';

describe('list', () => {
    afterEach(settled);

    afterAll(cleared);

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

    test('testAMachineWithNoJobManagerIsRefused: a machine whose shell has no `launchctl` is refused', async () => {
        // Given - a machine that answers no command
        const machine = newMachine('box', automations());

        // When - its automations are listed
        const [exit, , refused] = await machine.command('automations', 'list', '--on', 'box');

        // Then - it has no job manager of a Mac
        expect([exit, refused]).toStrictEqual([2, 'automations.no-job-manager: box']);
    });

    test('a Linux machine has no job manager of a Mac, never a list that could not be read', async () => {
        // Given - a Linux machine, which holds no `launchctl`
        const machine = newMachine('lin', automations()).on(systemOf(defineSystem(ubuntu)));

        // When - its automations are listed
        const [exit, , refused] = await machine.command('automations', 'list', '--on', 'lin');

        // Then - it has no job manager of a Mac, which its page draws as its empty state
        expect([exit, refused.split(':')[0]]).toStrictEqual([2, 'automations.no-job-manager']);
        expect(automations().pages?.[0]?.emptyWhen?.map((one) => one.code)).toStrictEqual([
            'automations.no-job-manager',
        ]);
    });
});
