import { describe, expect, test } from 'vitest';

import { machineOf } from '../machine.ts';

describe('machine', () => {
    // invariant: a reach of a machine that no process answers says so in the name of the app the shell was made for,
    // never another channel's (SPACES-3 read, finding 1).
    test('a terminal and a command that no process answers say the app the shell names did not answer', async () => {
        // Given - the reach of the app its process names Spwn Next, outside any process of the desktop
        const reach = machineOf('Spwn Next');

        // When - a terminal is opened and a command is run on a machine
        const said = [await reach.terminal('dev'), await reach.exec('dev', ['true'])];
        const signing = await reach.signIn('dev', 'claude');

        // Then - each is refused in that app's name
        expect(said).toStrictEqual([
            { state: 'refused', why: 'Spwn Next did not answer: it may be closing' },
            { state: 'refused', why: 'Spwn Next did not answer: it may be closing' },
        ]);
        expect(signing).toStrictEqual(said[0]);
    });
});
