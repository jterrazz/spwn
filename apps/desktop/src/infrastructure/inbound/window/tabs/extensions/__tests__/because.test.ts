import { describe, expect, test } from 'vitest';

import type { Cause } from '../../../../../../application/fleet/gateway.ts';
import type { Pending } from '../../../../../../application/fleet/read.ts';
import { becauseOf } from '../because.tsx';

const AT = Date.parse('2026-12-13T10:00:00Z');

const said = (value: Cause, sampled = AT) =>
    becauseOf({ at: AT, kept: false, kind: 'read', value }, sampled, 'Mac mini');

const program = (name: string, share: number) => ({ name, share });

describe('because', () => {
    test.each([
        [
            60,
            [program('Xcode', 48)],
            "Mostly Xcode, using half of Mac mini's power for the last minute.",
        ],
        [
            3,
            [program('Xcode', 62), program('node', 21), program('Docker', 6)],
            "Mostly Xcode, using two thirds of Mac mini's power right now.",
        ],
        [
            60,
            [program('Xcode', 25), program('node', 24), program('Docker', 23)],
            "Xcode, node and Docker, together using three quarters of Mac mini's power for the last minute.",
        ],
    ])('programs read over %i s are said in plain words', (over, programs, expected) => {
        // Given - what the engine names, the heaviest first
        const because = said({ over, programs });

        // Then - no figure in the sentence, and each one in the details
        expect(because).toMatchObject({ said: expected });
        expect(typeof because === 'object' ? because.figures : '').toContain(
            programs.map((one) => `${one.name} ${String(one.share)}%`).join(', '),
        );
    });

    test('on a machine, the power is said to be the machine its page is about', () => {
        // Given - the same program, read on a machine
        const value = { over: 60, programs: [program('Xcode', 48)] };

        // Then - it is the power of that machine
        expect(
            becauseOf({ at: AT, kept: false, kind: 'read', value }, AT, 'this machine'),
        ).toMatchObject({
            said: "Mostly Xcode, using half of this machine's power for the last minute.",
        });
    });

    test('without a program, a plain sentence stands above the words of the engine', () => {
        // Given - why the engine names none
        const why = 'more of its work waits, most often on a disk, than runs';

        // Then - both are said, and nothing once the overload is over
        expect(said({ programs: [], why })).toStrictEqual({
            engine: 'More of its work waits, most often on a disk, than runs.',
            said: 'No single program explains it.',
        });
        expect(said({ programs: [] })).toBeUndefined();
    });

    test('a cause the engine could not tell is not said to be no program', () => {
        // Given - samples the engine did not all read
        const why = 'its last three samples were not all read';

        // Then - it is said as not known
        expect(said({ programs: [], unknown: true, why })).toStrictEqual({
            engine: 'Its last three samples were not all read.',
            said: 'What overloads it is not known yet.',
        });
    });

    test('a cause read before the last sample of the graph names nothing', () => {
        // Given - a cause, then a sample one second younger
        const cause = { over: 60, programs: [program('Xcode', 48)] };

        // Then - it is only offered to look again
        expect(said(cause, AT + 1000)).toBe('older');
    });

    test('a look still waiting or lost says so', () => {
        // Given - no answer yet, then none
        const waiting = becauseOf({ kind: 'waiting' }, AT, 'this machine');
        const unread = becauseOf({ kind: 'unread', said: 'The engine left.' }, AT, 'this machine');

        // Then - no program is named
        expect([waiting, unread]).toStrictEqual([
            { said: 'Looking for what overloads it…' },
            { engine: 'The engine left.', said: 'What overloads it could not be read.' },
        ]);
    });

    test('a cause kept while it is looked for again says so, and what broke that look', () => {
        // Given - a cause of before the last sample, looked for again by its button
        const value = { over: 60, programs: [program('Xcode', 48)] };
        const kept = { at: AT, kept: true, kind: 'read', value } as const;
        const words = (refresh: Pending) => becauseOf({ ...kept, refresh }, AT + 1, 'Mac mini');

        // Then - never the button again while it is asked, nor the old programs as those of now
        expect(words({ kind: 'waiting' })).toStrictEqual({
            said: 'Looking for what overloads it…',
        });
        expect(words({ kind: 'unread', said: 'no' })).toMatchObject({ engine: 'no' });
    });
});
