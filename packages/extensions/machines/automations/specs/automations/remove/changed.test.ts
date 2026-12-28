import { newMachine } from '@spwn/core/engine/extensiontest';
import type { System } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
    backup,
    cleared,
    lay,
    mac,
    plist,
    removing,
    runs,
} from '../../../__tests__/automations/ground.ts';
import { automations } from '../../../extension.ts';

// value: a system that does something of its own just before its job manager takes a job out.
function before(system: System, does: () => void): System {
    return {
        boot: (ground) => {
            const booted = system.boot(ground);
            return {
                run: (argv) => {
                    if (argv[1] === 'bootout') {
                        does();
                    }
                    return booted.run(argv);
                },
            };
        },
        name: system.name,
    };
}

describe('changed', () => {
    afterEach(settled);

    afterAll(cleared);

    test('a file under the name of a job that gives another label is refused, and nothing is stopped', async () => {
        // Given - a Mac whose file named for the backup is the file of another job, its program gone
        const ground = mac();
        const file = join(ground.agents(), 'com.example.backup.plist');
        lay(file, plist('/Applications/Gone.app/gone', 'com.example.other'));
        const machine = ground.on();

        // When - the jobs are listed, then the backup is removed, its label typed again
        const [, listed] = await machine.command('automations', 'list', '--on', 'mac');
        machine.ran.splice(0);
        const told = await machine.command(...removing('com.example.backup'));

        // Then - it is judged no orphan and refused, nothing but the list ran, and the file stays
        expect(listed).not.toContain('com.example.backup');
        expect(told).toStrictEqual([
            2,
            '',
            'automations.outside: mac: com.example.backup: Library/LaunchAgents/com.example.backup.plist is the file of another job',
        ]);
        expect([runs(machine), existsSync(file)]).toStrictEqual([['launchctl list'], true]);
    });

    test('a file Spwn cannot read the label of is refused as such, and a label given twice counts once, the first', async () => {
        // Given - a Mac whose file of the backup is written in binary, gives no label, or gives two
        const ground = mac();
        const file = join(ground.agents(), 'com.example.backup.plist');
        const two = plist(backup, 'com.example.other').replace(
            '</dict>',
            '<key>Label</key><string>com.example.backup</string></dict>',
        );

        // When - the backup is removed under each
        const said: string[] = [];
        for (const written of ['bplist00\u0001', '<plist><dict></dict></plist>', two]) {
            lay(file, written);
            const told = await ground.on().command(...removing('com.example.backup'));
            said.push(told[2].split('backup.plist ').at(-1) ?? '');
        }

        // Then - each says why, and the file stays
        expect(said).toStrictEqual([
            'is written in binary, so Spwn cannot read its label',
            'gives no label Spwn can read',
            'is the file of another job',
        ]);
        expect(existsSync(file)).toBe(true);
    });

    test('a file edited while its job is stopped is left, and the removal says so', async () => {
        // Given - a Mac whose owner writes the file of the backup as its job is taken out
        const ground = mac();
        const file = join(ground.agents(), 'com.example.backup.plist');
        const edited = plist('/usr/local/bin/mine');
        const system = before(ground.system(), () => {
            lay(file, edited);
        });
        const machine = newMachine('mac', automations()).on(system).homed(ground.home, backup);

        // When - the backup is removed, its label typed again
        const [exit, , refused] = await machine.command(...removing('com.example.backup'));

        // Then - it fails saying the job is stopped and the file stays, and the file is the owner's
        expect([exit, refused]).toStrictEqual([
            1,
            'automations.not-removed: mac: com.example.backup: the job is stopped, and its file changed since it was read, so the file stays',
        ]);
        expect(readFileSync(file, 'utf8')).toBe(edited);
    });

    test('a label a dictionary of the job holds, or a comment, is not the label of the job', async () => {
        // Given - a Mac whose file gives the label in its environment and in a comment alone
        const ground = mac();
        const file = join(ground.agents(), 'com.example.backup.plist');
        const label = '<key>Label</key><string>com.example.backup</string>';
        lay(
            file,
            `<plist><dict><!-- ${label} --><key>EnvironmentVariables</key><dict>${label}</dict><key>Program</key><string>${backup}</string></dict></plist>`,
        );

        // When - the backup is removed, its label typed again
        const [exit] = await ground.on().command(...removing('com.example.backup'));

        // Then - it is refused, and the file stays
        expect([exit, existsSync(file)]).toStrictEqual([2, true]);
    });
});
