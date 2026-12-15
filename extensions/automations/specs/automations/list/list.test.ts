import { newMachine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';

import { automations } from '../../../extension.ts';
import { judge } from '../../../internal/domain/automations.ts';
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

    // invariant: a job launchd ended itself by SIGKILL, an idle agent or one past its time, is not failing; any other
    // status but 0 is, SIGTERM included, since it is sent from outside launchd as well (E2E-FIX-A #9).
    test('a job launchd ended by SIGKILL is not failing, and one ended by SIGTERM or that exited otherwise is', () => {
        // Given - a waiting job of no app Spwn knows
        const job = {
            app: '',
            exit: 0,
            group: '',
            label: 'com.example.idle',
            pid: 0,
            run: 'waiting',
        };

        // When - it is judged after each status
        const groups = [-9, -15, 78, 1].map((exit) => judge({ ...job, exit }, false).group);

        // Then - launchd's SIGKILL alone is no failure
        expect(groups).toStrictEqual(['unknown', 'failing', 'failing', 'failing']);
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

    test('a machine with no job manager of a Mac draws its page empty, never a list that could not be read', () => {
        // Given - the page the extension gives

        // When - the refusals it names as a state of the machine are read
        const states = automations().pages?.[0]?.emptyWhen?.map((one) => one.code);

        // Then - a machine with no `launchctl`, a Linux machine among them, is one
        expect(states).toStrictEqual(['automations.no-job-manager']);
    });
});
