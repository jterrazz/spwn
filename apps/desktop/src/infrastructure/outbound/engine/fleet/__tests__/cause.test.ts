import { describe, expect, test } from 'vitest';

import { causeOf } from '../cause.ts';
import { heard, last, line } from './bench.ts';
import { told } from './told.ts';

const XCODE = { name: 'Xcode', processes: 6, share: 48 };

describe('cause', () => {
    test('it is asked once for a look, watched while it lasts, and asked again for a new look', async () => {
        // Given - the engine's fleet, and its first device looked at
        const { engine, fleet, timer } = told();
        const look = fleet.cause?.('this-mac') ?? (() => () => undefined);
        const looks: Parameters<Parameters<typeof look>[0]>[0][] = [];
        const leave = look((read) => {
            looks.push(read);
        });
        engine
            .of('activity.cause')[0]
            ?.tell(line({ answer: { cause: 'programs', over: 60, programs: [XCODE] } }));

        // When - ten minutes pass, then the page is opened again
        timer.pass(600_000);
        const waited = engine.of('activity.cause').length;
        leave();
        await Promise.resolve();
        const [fresh] = heard(look);

        // Then - one call for each look, and nothing kept of the one before
        expect(fresh).toStrictEqual({ kind: 'waiting' });
        expect([waited, engine.of('activity.cause').length]).toStrictEqual([1, 2]);
        expect(last(looks)).toMatchObject({
            kind: 'read',
            value: { over: 60, programs: [{ name: 'Xcode', share: 48 }] },
        });
    });

    test('each of its four answers is read, and any other is none', () => {
        // Given - the four words of the contract, a program without a share, and a word it does not have
        const answers = [
            { cause: 'programs', over: 3, programs: [XCODE] },
            { cause: 'unexplained', over: 3, why: 'many short programs use it' },
            { cause: 'not-overloaded' },
            { cause: 'not-known', why: 'its last three samples were not all read' },
            { cause: 'programs', programs: [{ name: 'Xcode' }] },
            { cause: 'other' },
        ];

        // Then - nothing is made up
        expect(answers.map((answer) => causeOf(answer))).toStrictEqual([
            { over: 3, programs: [{ name: 'Xcode', share: 48 }] },
            { over: 3, programs: [], why: 'many short programs use it' },
            { programs: [] },
            { programs: [], unknown: true, why: 'its last three samples were not all read' },
            undefined,
            undefined,
        ]);
    });
});
