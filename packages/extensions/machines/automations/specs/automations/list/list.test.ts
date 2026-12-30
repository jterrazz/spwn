import { newMachine } from '@spwn/core/engine/extensiontest';
import { Mode, refused } from '@spwn/core/extension';
import { settled } from '@spwn/test/double';

import { cleared, mac, runs } from '../../../__tests__/automations/ground.ts';
import { automations } from '../../../extension.ts';
import { judge } from '../../../internal/domain/automations.ts';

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

    test('the files of every job are asked together, then the programs they name, however many jobs there are', async () => {
        // Given - a Mac of five hundred jobs, two of them with a file in the user's own folder
        const ground = mac();
        for (let at = 0; at < 495; at += 1) {
            ground.jobs[`com.apple.job-${String(at)}`] = { exit: 0, pid: 0 };
        }
        const machine = ground.on();

        // When - its automations are listed
        const [exit, answer] = await machine.command('automations', 'list', '--on', 'mac');

        // Then - the orphan is found, by one listing, one read of the files and one look at the programs
        expect([
            exit,
            answer.includes('"label":"com.example.gone","group":"orphan"'),
        ]).toStrictEqual([0, true]);
        expect(machine.ran).toStrictEqual([
            'launchctl list',
            'read: Library/LaunchAgents: 499',
            'installed: 2',
        ]);
    });

    // invariant: a job launchd ended itself by SIGKILL, an idle agent or one past its time, is not failing; any other
    // status but 0 is, SIGTERM included, since it is sent from outside launchd as well.
    test(
        'a job launchd ended by SIGKILL is not failing, and one ended by SIGTERM or that exited otherwise is',
        launchdStatus,
    );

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
        const [exit, , why] = await machine.command('automations', 'list', '--on', 'box');

        // Then - it has no job manager of a Mac
        expect([exit, why]).toStrictEqual([2, 'automations.no-job-manager: box']);
    });

    test('a stopped machine is refused by its state, its name said once', async () => {
        // Given - a Mac that is stopped, as its host says it
        const look = { repair: 'look', type: refused, when: 'it ran nothing' };
        const reason = new Mode({ ...look, code: 'machine.resting', resting: 'stopped' });
        const unasked = new Mode({ ...look, code: 'machine.unasked' });
        const machine = newMachine('mac', automations()).unplug(
            unasked.because('mac', reason.of('mac')),
        );

        // When - its automations are listed, and one is removed
        const told = [
            await machine.command('automations', 'list', '--on', 'mac'),
            await machine.command('automations', 'remove', 'com.example.gone', '--on', 'mac'),
        ];

        // Then - neither says it could not be read
        const off = [2, '', 'automations.machine-off: mac'] as const;
        expect(told).toStrictEqual([off, off]);
    });

    test('a machine with no job manager of a Mac draws its page empty, never a list that could not be read', () => {
        // Given - the page the extension gives

        // When - the refusals it names as a state of the machine are read
        const states = automations().pages?.[0]?.emptyWhen?.map((one) => one.code);

        // Then - a machine with no `launchctl`, a Linux machine among them, is one
        expect(states).toStrictEqual(['automations.no-job-manager']);
    });
});

function launchdStatus(): void {
    // Given - a waiting launchd job has no live process
    const job = {
        app: '',
        exit: 0,
        group: '',
        label: 'com.example.idle',
        pid: 0,
        run: 'waiting',
    };

    const groups = [-9, -15, 78, 1].map((exit) => judge({ ...job, exit }, false).group);

    // Then - SIGKILL leaves its status unknown while SIGTERM and nonzero exits indicate failure
    expect(groups).toStrictEqual(['unknown', 'failing', 'failing', 'failing']);
}
