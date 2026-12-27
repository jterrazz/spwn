import { describe, expect, test } from 'vitest';

import type { Opened } from '../../../../application/gateway/shell.ts';
import { held, machineOf } from '../machine.ts';

describe('machine', () => {
    // invariant: a reach of a machine that no process answers says so in the name of the app the shell was made for,
    // never another channel's.
    test('a terminal and a command that no process answers say the app the shell names did not answer', async () => {
        // Given - the reach of the app its process names Spwn Next, outside any process of the desktop
        const reach = machineOf('Spwn Next');

        // When - a terminal is opened and a command is run on a machine
        const said = [await reach.terminal('dev'), await reach.exec('dev', ['true'])];
        const signing = await reach.signIn('dev', 'claude');
        const page = await reach.page('https://github.com/login/device');

        // Then - each is refused in that app's name
        expect(said).toStrictEqual([
            { state: 'refused', why: 'Spwn Next did not answer: it may be closing' },
            { state: 'refused', why: 'Spwn Next did not answer: it may be closing' },
        ]);
        expect(signing).toStrictEqual(said[0]);
        expect(page).toStrictEqual(said[0]);
    });

    test('a sign-in asked again before it is answered opens one Terminal, and can be asked anew after', async () => {
        // Given - a door that answers when told
        const asked: string[] = [];
        const answers: ((opened: Opened) => void)[] = [];
        const open = held(async (machine, service) => {
            asked.push(`${service} on ${machine}`);
            return await new Promise<Opened>((resolve) => {
                answers.push(resolve);
            });
        });
        const both = Promise.all([open('dev', 'claude'), open('dev', 'claude')]);
        const once = [...asked];
        answers[0]?.({ state: 'refused', why: 'Terminal did not open' });
        const said = await both;
        const anew = open('dev', 'claude');
        answers[1]?.({ state: 'done' });

        // Then - both presses hear the one answer, and the next press is a new one
        expect(once).toStrictEqual(['claude on dev']);
        expect(said[1]).toStrictEqual(said[0]);
        await expect(anew).resolves.toStrictEqual({ state: 'done' });
        expect(asked).toHaveLength(2);
    });
});
