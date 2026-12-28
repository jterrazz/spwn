import { background, newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';

import { stamp } from '../../../__tests__/activity/clock.ts';
import { fake } from '../../../__tests__/activity/fake.adapter.ts';
import { samples } from '../../../contract/activity.ts';
import { activity } from '../../../extension.ts';
import { Causes } from '../../../internal/application/cause.ts';
import type { Load } from '../../../internal/domain/programs.ts';
import { plain } from '../../../internal/domain/programs.ts';
import { linuxReading } from '../../../internal/domain/reducing.ts';
import { kernel } from '../../../internal/infrastructure/kernel/meter.ts';

// value: a machine whose last samples were that busy, a minute apart.
async function busied(...percents: readonly (number | undefined)[]): Promise<Machine> {
    const machine = newMachine('dev', activity());
    for (const [at, busy] of percents.entries()) {
        const read = busy === undefined ? { unread: 'cut' } : { busy };
        await machine.remember(
            background(),
            samples,
            JSON.stringify({ at: stamp(at * 60), ...read }),
        );
    }
    return machine;
}

// value: a machine all at work, by nobody a reading could say, over a minute.
const quiet: Load = { over: 60, programs: [], unnamed: 0, used: 100 };

function answering(load: Load): { readonly asked: () => number; readonly causes: Causes } {
    let asked = 0;
    const causes = new Causes(
        fake(new Map(), async () => {
            asked += 1;
            return await Promise.resolve(load);
        }),
    );
    return { asked: () => asked, causes };
}

describe('cause', () => {
    test('a name is said on one line of forty letters at most, with no mark that hides or turns it', () => {
        // Given - names of files with an escape, a mark that turns the text, half a letter, and two hundred letters
        const names = [
            'a\u001B[31mred',
            'gpj.\u202Etool',
            'програ\uFFFD',
            'n'.repeat(200),
            '\u200F',
        ];

        // Then - each is what a person can read, and one of marks alone is no name
        expect(names.map(plain)).toStrictEqual([
            'a[31mred',
            'gpj.tool',
            'програ',
            `${'n'.repeat(39)}…`,
            '',
        ]);
    });

    test('an overloaded machine is read once per sample, however many ask', async () => {
        // Given - an overloaded machine, and a meter that counts its readings
        const machine = await busied(120, 130, 113);
        const programs = [{ name: 'node', processes: 2, share: 60 }];
        const { asked, causes } = answering({ ...quiet, programs, used: 70 });

        // When - two ask together, one after, then one once another sample came
        const [first] = await Promise.all([
            causes.read(background(), machine),
            causes.read(background(), machine),
        ]);
        await causes.read(background(), machine);
        const before = asked();
        await machine.remember(
            background(),
            samples,
            JSON.stringify({ at: stamp(600), busy: 140 }),
        );
        await causes.read(background(), machine);

        // Then - one reading for the first sample, one for the next
        expect([before, asked()]).toStrictEqual([1, 2]);
        expect(first).toStrictEqual({
            at: machine.now(),
            busy: 113,
            cause: 'programs',
            machine: 'dev',
            over: 60,
            programs,
            used: 70,
        });
    });

    test.each<[string, number, Partial<Load>, string]>([
        [
            'has ended',
            113,
            { used: 9, waits: 0 },
            'what overloaded it seems to have ended: its processors are mostly free now',
        ],
        [
            'waits more than it runs',
            230,
            { programs: [{ name: 'node', processes: 1, share: 50 }], used: 50, waits: 180 },
            'more of its work waits, most often on a disk, than runs',
        ],
        [
            'is of many short programs',
            113,
            { begun: 200, missed: 80, waits: 0 },
            'many short programs use it, each ended before it could be named',
        ],
        [
            'is of a program with no name',
            113,
            { programs: [{ name: 'node', processes: 1, share: 6 }], unnamed: 94, waits: 0 },
            'a program with no name Spwn can say uses 94 % of its processors',
        ],
        ['is not told', 113, { used: 9 }, 'Spwn could not tell which programs overload it'],
    ])('work that %s names nobody, and says why', async (_, busy, load, why) => {
        // Given - an overloaded machine, and what was read of it
        const machine = await busied(busy, busy, busy);
        const { causes } = answering({ ...quiet, ...load });

        // When - its cause is asked
        const answer = await causes.read(background(), machine);

        // Then - no program is blamed
        expect(answer).toStrictEqual({
            at: machine.now(),
            busy,
            cause: 'unexplained',
            machine: 'dev',
            over: 60,
            used: load.used ?? 100,
            why,
        });
    });

    test.each([
        ['calm', [20, 20, 95], { cause: 'not-overloaded' }],
        [
            'with a sample not read',
            [120, undefined, 120],
            { cause: 'not-known', why: 'its last three samples were not all read' },
        ],
    ] as const)('a machine %s is not read at all', async (_, percents, want) => {
        // Given - its samples, and a meter that counts its readings
        const machine = await busied(...percents);
        const { asked, causes } = answering(quiet);

        // When - its cause is asked
        const answer = await causes.read(background(), machine);

        // Then - the answer says so, and nothing ran
        expect([answer, asked()]).toStrictEqual([{ machine: 'dev', ...want }, 0]);
    });

    test('an overloaded machine that does not say its programs is not known, with why, never an empty list', async () => {
        // Given - an overloaded Linux machine that refuses the reading
        const machine = await busied(120, 130, 113);
        machine.answer('Linux\n', 0, 'uname', '-s').answer('', 1, '/bin/sh', '-c', linuxReading);

        // When - its cause is asked
        const answer = await new Causes(kernel).read(background(), machine);

        // Then - not known
        expect(answer).toStrictEqual({
            at: machine.now(),
            busy: 113,
            cause: 'not-known',
            machine: 'dev',
            why: '`/proc` answered exit 1',
        });
    });
});
