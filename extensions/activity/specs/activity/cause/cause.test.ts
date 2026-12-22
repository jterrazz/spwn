import { background, newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';

import { samples } from '../../../contract/activity.ts';
import { activity } from '../../../extension.ts';
import { Causes } from '../../../internal/application/cause.ts';
import type { Load } from '../../../internal/domain/programs.ts';
import { linuxPrograms, linuxReading, macPrograms } from '../../../internal/domain/programs.ts';
import { kernel } from '../../../internal/infrastructure/kernel/meter.ts';
import { stamp } from '../__setup__/clock.ts';
import { fake } from '../__setup__/fake.adapter.ts';

const secret = 'words-a-person-typed';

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

// value: one process as `/proc/<pid>/stat` says it, by what it has used of the processors.
function stat(pid: number, comm: string, ticks: number): string {
    return `${String(pid)} (${comm}) S 1 1 1 0 -1 0 0 0 0 0 ${String(ticks)} 0 0 0 20 0 1 0 ${String(pid)}`;
}

// value: what a Linux machine says over 400 ticks of its processors, idle or waiting on a disk for that many of them.
function linuxSaid(rest: { readonly idle: number; readonly waits: number }): string {
    const { idle, waits } = rest;
    return [
        'cpu  100 0 0 1000 0 0 0 0 0 0',
        stat(10, 'MainThread', 50),
        stat(11, 'MainThread', 50),
        stat(12, `npm run ${secret}`, 0),
        '--',
        `cpu  ${String(500 - idle - waits)} 0 0 ${String(1000 + idle)} ${String(waits)} 0 0 0 0 0`,
        stat(10, 'MainThread', 150),
        stat(11, 'MainThread', 150),
        stat(12, `npm run ${secret}`, 60),
        '--',
        'lrwxrwxrwx 1 me me 0 Dec 22 14:21 /proc/10/exe -> /home/me/private/node',
        'lrwxrwxrwx 1 me me 0 Dec 22 14:21 /proc/11/exe -> /home/me/private/node (deleted)',
        '',
    ].join('\n');
}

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
    test('a Linux machine names each program by its executable, its processes together, and never what one was started with', () => {
        // Given - two processes of node, and one that wrote a secret in its own name
        const load = linuxPrograms(linuxSaid({ idle: 0, waits: 0 }));

        // Then - shares of all the processors, and the first word alone of a name that can be written
        expect(load).toStrictEqual({
            programs: [
                { name: 'node', processes: 2, share: 50 },
                { name: 'npm', processes: 1, share: 15 },
            ],
            used: 100,
        });
    });

    test('a Mac groups the helpers of an app under its name, and believes no path that does not end in the name the kernel holds', () => {
        // Given - an app and its helper, a service, and a process that wrote a secret where its path was
        const shares = [
            '  10 200.0 Google Chrome',
            '  11 100.0 Google Chrome He',
            '  12  40.0 com.apple.Virtua',
            '  13  20.0 node',
        ].join('\n');
        const app = '/Applications/Google Chrome.app/Contents';
        const paths = [
            `   10 ${app}/MacOS/Google Chrome`,
            `   11 ${app}/Frameworks/Helpers/Google Chrome Helper.app/Contents/MacOS/Google Chrome Helper`,
            '   12 /System/Library/X.xpc/Contents/MacOS/com.apple.Virtualization.VirtualMachine',
            `   13 /srv/${secret}.app/run`,
        ].join('\n');

        // When - they are read on four processors
        const load = macPrograms(shares, paths, 4);

        // Then - names a person knows, shares of all four
        expect(load).toStrictEqual({
            programs: [
                { name: 'Google Chrome', processes: 2, share: 75 },
                { name: 'Virtual machine', processes: 1, share: 10 },
                { name: 'node', processes: 1, share: 5 },
            ],
            used: 90,
        });
    });

    test('an overloaded machine is read once per sample, however many ask', async () => {
        // Given - an overloaded machine, and a meter that counts its readings
        const machine = await busied(120, 130, 113);
        const programs = [{ name: 'node', processes: 2, share: 60 }];
        const { asked, causes } = answering({ programs, used: 70 });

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
            programs,
            used: 70,
        });
    });

    test('work that waits on a disk is explained by no program, and none is named', async () => {
        // Given - a machine four times past its processors, which its programs barely use
        const machine = await busied(400, 400, 400);
        const load = linuxPrograms(linuxSaid({ idle: 100, waits: 250 }));
        const { causes } = answering({
            ...load,
            programs: [{ name: 'node', processes: 1, share: 12 }],
        });

        // When - its cause is asked
        const answer = await causes.read(background(), machine);

        // Then - the processors are mostly free, and nobody is blamed
        expect(answer).toStrictEqual({
            at: machine.now(),
            busy: 400,
            cause: 'unexplained',
            machine: 'dev',
            used: 13,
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
        const { asked, causes } = answering({ programs: [], used: 0 });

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
