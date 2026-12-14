import { describe, expect, test } from 'vitest';

import { factsOf, headOf, poseOf, stepsOf, summed } from '../walk.ts';
import { ALLOWED, FIRST, NOT_YET, REFUSED } from './walked.ts';

describe('walk', () => {
    test('the Guide has four steps, and a fifth before Ready only where the account is to be set up for machines', () => {
        // Given - a Guide whose engine asks for no setup, and one whose engine does
        const asked = {
            ...FIRST,
            machines: { made: false, said: ['warn', 'Not set up'] },
        } as const;

        // Then - four steps, then five with Machines before Ready
        expect(stepsOf(FIRST)).toStrictEqual(['name', 'reach', 'close', 'ready']);
        expect(stepsOf(asked)).toStrictEqual(['name', 'reach', 'close', 'machines', 'ready']);
    });

    test('the name step says what was checked of this device, one fact per thing read', () => {
        // Given - a device that passes, one short of room, one that is not Apple silicon, and one never read
        const short = { chip: 'apple', said: ['warn', '21 GB free, 50 GB needed'] } as const;
        const other = { chip: 'other', said: ['bad', 'Not Apple silicon'] } as const;
        const unread = { said: ['off', 'Not read'] } as const;
        const { hypervisor: _none, ...blind } = FIRST;

        // Then - the chip is said even beside a short disk, never beside a chip that is not, and nothing is invented
        expect(factsOf(FIRST)).toStrictEqual([
            ['ok', 'Apple silicon'],
            ['ok', '212 GB free'],
            ['ok', 'Tart, trusted'],
        ]);
        expect(factsOf({ ...blind, mac: short })).toStrictEqual([
            ['ok', 'Apple silicon'],
            ['warn', '21 GB free, 50 GB needed'],
        ]);
        expect(factsOf({ ...blind, mac: other })).toStrictEqual([['bad', 'Not Apple silicon']]);
        expect(factsOf({ ...blind, mac: unread })).toStrictEqual([['off', 'Not read']]);
        expect(
            factsOf({ ...FIRST, hypervisor: { name: 'Tart', trust: 'not-placed' } }).at(-1),
        ).toStrictEqual(['off', 'Tart, not placed']);
    });

    test('the ghost sleeps through the walk and wakes at Ready, breathing only when nothing is missing', () => {
        // Given - the walk before Ready, then Ready with Local Network allowed, not allowed, and on another chip
        const allowed = { ...FIRST, network: ALLOWED };
        const other = {
            ...allowed,
            mac: { chip: 'other', said: ['bad', 'Not Apple silicon'] },
        } as const;

        // Then - asleep until Ready, awake there, and looking on where something is missing
        expect(
            (['name', 'reach', 'close', 'machines'] as const).map((step) => poseOf(step, allowed)),
        ).toStrictEqual(['sleep', 'sleep', 'sleep', 'sleep']);
        expect(poseOf('ready', allowed)).toBe('breath');
        expect(poseOf('ready', FIRST)).toBe('look');
        expect(poseOf('ready', other)).toBe('look');
    });

    test('the last step says the name the owner typed, what is missing, or that no machine runs here, in the name of its app', () => {
        // Given - Ready with everything allowed, with Local Network refused, and on a chip that is not Apple silicon
        const allowed = { ...FIRST, network: ALLOWED };
        const refused = { ...FIRST, network: REFUSED };
        const other = {
            ...allowed,
            mac: { chip: 'other', said: ['bad', 'Not Apple silicon'] },
        } as const;
        const drawn = { app: 'Spwn Next', name: 'Spwn' };

        // Then - the typed name is never renamed, and every other sentence names the app
        expect(headOf('ready', allowed, drawn).title).toBe('Spwn is ready');
        expect(headOf('ready', allowed, { app: 'Spwn Next', name: '' }).title).toBe(
            'Spwn Next is ready',
        );
        expect(headOf('ready', refused, drawn)).toStrictEqual({
            said: 'Local Network: find it in Settings, under Permissions, and in the Inbox. Spwn Next reminds you once per version.',
            title: 'Spwn Next runs. One thing is missing.',
        });
        expect(headOf('ready', other, drawn).title).toBe('Spwn Next runs no machine on this Mac');
        expect(headOf('reach', refused, drawn)).toStrictEqual({
            need: 'Needed to reach your machines',
            said: 'macOS refused. A new machine would never answer.',
            title: 'Let Spwn Next reach your machines',
        });
    });

    test('a Local Network macOS has not let through yet claims no refusal, under its question and at Ready', () => {
        // Given - the walk after a first ask macOS held to its end
        const held = { ...FIRST, network: NOT_YET };

        // Then - its step says to answer the prompt, Ready sums it not allowed yet, and the ghost looks on
        expect(headOf('reach', held, { app: 'Spwn Next', name: '' }).said).toBe(
            'macOS has not let Spwn Next through yet. Choose Allow in its prompt, then try again.',
        );
        expect(summed(held)[1]).toStrictEqual(['Local Network', ['warn', 'Not allowed yet']]);
        expect(poseOf('ready', held)).toBe('look');
    });

    test('the last step sums this device, Local Network, the login item and Notifications, each as it is', () => {
        // Given - a login item macOS holds for approval, Notifications turned off, Local Network refused
        const held = {
            ...FIRST,
            login: { on: false, said: ['bad', 'Denied'], switched: false },
            network: REFUSED,
            notifications: { asked: false, said: ['bad', 'Denied'] },
        } as const;

        // Then - On or Off only where a press turns the item, and the desktop's own words elsewhere
        expect(summed(FIRST)).toStrictEqual([
            ['This Mac', ['ok', 'Apple silicon · 212 GB free']],
            ['Local Network', ['warn', 'Not checked']],
            ['Open at login', ['ok', 'On']],
            ['Notifications', ['off', 'Not asked']],
        ]);
        expect(summed(held)).toStrictEqual([
            ['This Mac', ['ok', 'Apple silicon · 212 GB free']],
            ['Local Network', ['warn', 'Not allowed']],
            ['Open at login', ['bad', 'Denied']],
            ['Notifications', ['bad', 'Turned off']],
        ]);
    });
});
