import { describe, expect, test } from 'vitest';

import type { Cause } from '../../../../../../application/fleet/gateway.ts';
import { becauseOf } from '../because.tsx';

const AT = Date.parse('2026-12-13T10:00:00Z');

const said = (value: Cause, sampled = AT) =>
    becauseOf({ at: AT, kept: false, kind: 'read', value }, sampled);

const program = (name: string, share: number) => ({ name, share });

describe('because', () => {
    test.each([
        [60, [program('Xcode', 48)], 'Mostly Xcode, using half of its power for the last minute.'],
        [
            3,
            [program('Xcode', 62), program('node', 21), program('Docker', 6)],
            'Mostly Xcode, using two thirds of its power right now.',
        ],
        [
            60,
            [program('Xcode', 25), program('node', 24), program('Docker', 23)],
            'Xcode, node and Docker, together using three quarters of its power for the last minute.',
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
        const waiting = becauseOf({ kind: 'waiting' }, AT);
        const unread = becauseOf({ kind: 'unread', said: 'The engine left.' }, AT);

        // Then - no program is named
        expect([waiting, unread]).toStrictEqual([
            { said: 'Looking for what overloads it…' },
            { engine: 'The engine left.', said: 'What overloads it could not be read.' },
        ]);
    });
});
