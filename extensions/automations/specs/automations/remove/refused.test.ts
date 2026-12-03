import { background, newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';
import { existsSync, renameSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

import { notYours, outside } from '../../../contract/automations.ts';
import { automations } from '../../../extension.ts';
import { cleared, lay, mac, plist, removing, runs } from '../__setup__/ground.ts';
import type { Ground } from '../__setup__/ground.ts';

async function said(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
        return 'answered';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: a file outside the user's jobs, laid on a Mac whose machine is booted: the file that must stay.
type Outside = {
    readonly cause: string;
    readonly label: string;
    readonly lays: (ground: Ground, machine: Machine) => Promise<string>;
    readonly name: string;
};

const cases: readonly Outside[] = [
    {
        cause: 'system.no-file',
        label: 'com.vendor.agent',
        lays: async (ground) => {
            const file = join(ground.root, 'Library', 'LaunchAgents', 'com.vendor.agent.plist');
            lay(file, plist('/Library/Vendor/agent'));
            return await Promise.resolve(file);
        },
        name: 'a job of every user',
    },
    {
        cause: 'system.link',
        label: 'com.example.backup',
        lays: async (ground, machine) => {
            await machine.run(background(), 'true');
            machine.ran.splice(0);
            const elsewhere = join(ground.root, 'elsewhere');
            renameSync(ground.agents(), elsewhere);
            symlinkSync(elsewhere, ground.agents());
            return join(elsewhere, 'com.example.backup.plist');
        },
        name: 'a linked folder',
    },
    {
        cause: 'system.no-file',
        label: 'com.example.sync',
        lays: async (ground) =>
            await Promise.resolve(join(ground.agents(), 'com.example.backup.plist')),
        name: 'a file that is not there',
    },
];

describe('refused', () => {
    afterEach(settled);

    afterEach(() => {
        cleared();
    });

    test.each(cases.map((one) => [one.name, one] as const))(
        "testAFileOutsideTheUsersJobsIsRefusedAndStays: %s is refused after the door's read, and stays",
        async (_name, { cause, label, lays }) => {
            // Given - a Mac whose job manager also holds a job of every user, and the file outside the user's jobs
            const ground = mac();
            ground.jobs['com.vendor.agent'] = { exit: 0, pid: 0 };
            const machine = ground.on();
            const stays = await lays(ground, machine);

            // When - the job is removed, its label typed again, then the jobs are listed
            const [exit, , refused] = await machine.command(...removing(label));
            const ran = [...runs(machine)];
            const [, listed] = await machine.command('automations', 'list', '--on', 'mac', '--all');

            // Then - it is refused as outside, nothing but the list ran, the file stays, and the job is still listed
            expect([
                exit,
                refused.startsWith(`automations.outside: mac: ${label}: ${cause}`),
            ]).toStrictEqual([2, true]);
            expect([ran, existsSync(stays)]).toStrictEqual([['launchctl list'], true]);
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
        const [exit, , refused] = await machine.command(...removing('../../.zshrc'));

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
        const [exit, , refused] = await machine.command(...removing('com.example.backup'));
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
        const told = await machine.command(...removing('com.apple.system-wide'));
        const ran = [...runs(machine)];
        const rooted = await said(machine.root(background(), 'bootout'));

        // Then - it is not the user's, only the list ran, and root is not granted
        expect(told).toStrictEqual([2, '', 'automations.not-yours: mac: com.apple.system-wide']);
        expect(notYours.repair).toContain(
            'run it yourself in a terminal: `sudo launchctl bootout system/<label>`',
        );
        expect([ran, rooted]).toStrictEqual([
            ['launchctl list'],
            'extension.not-granted: automations: run-as-root',
        ]);
    });

    test("testSpwnsOwnJobIsNeverRemovedFromHere: Spwn's own job is refused before anything runs", async () => {
        // Given - a Mac of five jobs
        const machine = mac().on();

        // When - Spwn's own job is removed, its label typed again
        const told = await machine.command(...removing('sh.spwn.next'));

        // Then - it is Spwn's own, and nothing ran
        expect([...told, machine.ran]).toStrictEqual([
            2,
            '',
            'automations.spwns-own: sh.spwn.next',
            [],
        ]);
    });
});
