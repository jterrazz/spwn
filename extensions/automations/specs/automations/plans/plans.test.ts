import { settled } from '@spwn/test/double';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { backup, cleared, mac, removing, runs } from '../__setup__/ground.ts';

function planning(label: string): readonly string[] {
    return ['automations', 'remove', '--on', 'mac', label, '--plan'];
}

describe('plans', () => {
    afterEach(settled);

    afterAll(cleared);

    test('a removal foretold names the job it stops, what it runs and the file it deletes, and does neither', async () => {
        // Given - a Mac with the backup of its user
        const ground = mac();
        const machine = ground.on();

        // When - its removal is foretold, with no label typed again
        const [exit, plan] = await machine.command(...planning('com.example.backup'));
        const ran = runs(machine);

        // Then - the job and its file are named, only reads ran, and the file is there
        const file = 'Library/LaunchAgents/com.example.backup.plist';
        const { steps, writes } = JSON.parse(plan) as {
            readonly steps: readonly string[];
            readonly writes: readonly string[];
        };
        expect(exit).toBe(0);
        expect(steps[0]).toStartWith(
            `Stop com.example.backup on mac, which runs ${backup}, by \`launchctl bootout gui/`,
        );
        expect(steps[1]).toBe(`Delete its file ~/${file}, so it no longer starts by itself`);
        expect(writes).toStrictEqual([`mac:~/${file}`]);
        expect([ran, existsSync(join(ground.home, file))]).toStrictEqual([
            ['launchctl list', 'id -u'],
            true,
        ]);
    });

    test.each(['com.example.nobody', 'com.example.sync', 'sh.spwn.next'])(
        'the removal of %s is refused by its plan as by itself',
        async (label) => {
            // Given - a Mac with jobs that are not its user's to remove
            const ground = mac();

            // When - the removal is foretold, then asked with its label typed again
            const plan = await ground.on().command(...planning(label));
            const asked = await ground.on().command(...removing(label));

            // Then - both are refused in the same words
            expect(asked[0]).toBe(2);
            expect(plan).toStrictEqual(asked);
        },
    );
});
