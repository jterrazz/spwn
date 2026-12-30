import { background, newMachine } from '@spwn/core/engine/extensiontest';
import { systemOf } from '@spwn/core/engine/extensiontest/systems';
import { Mode } from '@spwn/core/extension';
import { defineSystem, macos, settled, ubuntu } from '@spwn/test/double';

import {
    hardware,
    readEach,
    readings,
    reporting,
    silence,
} from '../../../__tests__/activity/meter.ts';
import type { Open } from '../../../__tests__/activity/meter.ts';
import { shelled } from '../../../__tests__/activity/shell.ts';
import { activity } from '../../../extension.ts';
import { reading as asking } from '../../../internal/domain/asking.ts';
import { kernels } from '../../../internal/domain/reading.ts';
import { kernel } from '../../../internal/infrastructure/kernel/meter.ts';

const probe = { name: 'probe', summary: 'a probe' } as const;

const open: Open = (reading, silent) => {
    const system = systemOf(reporting(reading));
    const machine = newMachine('dev', probe).on(shelled(system));
    return { machine: silent ? machine.unplug() : machine, meter: kernel };
};

describe('kernel', () => {
    afterEach(settled);

    test('testTheMeterReadsWhatTheKernelOfEachSystemReports: a machine at work is read whole: its system, how busy it is, its memory, its disk, what it wrote and received', async () => {
        // Given - the readings every adapter is held to
        const want = readings;

        // When - each is read from a machine whose kernel reports it
        const got = await readEach(open);

        // Then - each is read whole
        expect(got).toStrictEqual(want);
    });

    test('testTheMeterReadsWhatTheKernelOfEachSystemReports: a machine that says nothing is an error that says why, never a zero', async () => {
        // Given - a machine that answers nothing
        const why = await silence(open);

        // Then - it fails with the program that did not answer
        expect(why).toBe('`/bin/sh` did not answer: the machine does not answer');
    });

    // invariant: a sample is held to a bound of its own, longer than the 5 s `netstat -ib` took on a Mac, never the 2 s
    // of the beat that cut every sample of it.
    test('a sample is bounded past the time a slow Mac takes to answer it', sampleLimit);

    // invariant: a program that did not answer is said by the sentence of its failure, never its code.
    test(
        'a program cut by a failure of the machine is said in words, never by a code',
        failedProgram,
    );

    test('one sample runs one program on the machine, whatever its system, and a Mac that has `nproc` on its path is still read as a Mac', async () => {
        // Given - Ubuntu, a Mac, and a Mac with `nproc` on its path
        const withNproc = defineSystem({ ...macos, programs: [...macos.programs, 'nproc'] });

        // When - each is read
        const got: { ran: readonly string[]; system: string }[] = [];
        for (const system of [ubuntu, macos, withNproc]) {
            const machine = newMachine('dev', probe).on(shelled(systemOf(system)));
            const reading = await kernel.read(background(), machine);
            got.push({ ran: machine.ran, system: reading.system });
        }

        // Then - each ran its shell once and is read as its kernel says
        expect(got).toStrictEqual(
            [ubuntu, macos, withNproc].map((system) => ({
                ran: [`/bin/sh -c ${asking}`],
                system: String(kernels.get(hardware(system).kernel ?? '')),
            })),
        );
    });

    test.each([
        ['disk', { disk: undefined }, 'df', '`df -Pk /` answered exit 127'],
        ['processors', { busy: undefined, cores: undefined }, 'nproc', '`nproc` answered exit 127'],
    ] as const)(
        'a machine that does not say its %s says the others',
        async (...[, gone, program, why]) => {
            // Given - Ubuntu without that program
            const system = systemOf(ubuntu);
            const without = shelled({
                boot: (ground) => {
                    const machine = system.boot(ground);
                    return {
                        run: (argv) =>
                            argv[0] === program
                                ? { exit: 127, stderr: '', stdout: '' }
                                : machine.run(argv),
                    };
                },
                name: system.name,
            });
            const answering = shelled(systemOf(ubuntu));
            const whole = await kernel.read(background(), newMachine('dev', probe).on(answering));

            // When - it is read
            const got = await kernel.read(background(), newMachine('dev', probe).on(without));

            // Then - that part is left out with why, and the others are the same
            expect({ ...got, ...gone }).toStrictEqual({ ...whole, ...gone, missing: [why] });
            expect(Object.keys(got)).not.toContain(Object.keys(gone)[0]);
        },
    );

    test('testTheDiskOfAMacIsTheVolumeItsDataIsOn: what the root of a Mac says is not read', async () => {
        // Given - a Mac whose root and whose data volume say different things
        const system = defineSystem({
            ...macos,
            ground: {
                ...macos.ground,
                hardware: {
                    ...hardware(macos),
                    data: { size: 500 * 2 ** 30, used: 300 * 2 ** 30 },
                    root: { size: 500 * 2 ** 30, used: 12 * 2 ** 30 },
                },
            },
        });
        const machine = newMachine('dev', probe).on(shelled(systemOf(system)));

        // When - it is read
        const reading = await kernel.read(background(), machine);

        // Then - its disk is its data volume
        expect(reading.disk).toStrictEqual({ total: 500 * 2 ** 30, used: 300 * 2 ** 30 });
    });

    test('testAMachineThatDoesNotSayItsKernelIsNotRead: a machine that does not say its kernel is not read, for that reason, and is asked nothing more', async () => {
        // Given - a machine that answers nothing
        const machine = newMachine('dev', probe);

        // When - it is read
        const why = await kernel
            .read(background(), machine)
            .then(() => '')
            .catch((error: unknown) => (error instanceof Error ? error.message : String(error)));

        // Then - it is not read, for the first program, and nothing else was asked
        expect({ ran: machine.ran.length <= 1, why }).toStrictEqual({
            ran: true,
            why: '`/bin/sh` answered exit 127',
        });
    });
});

function sampleLimit(): void {
    // Given - the activity extension schedules a sample on a slow Mac
    const [job] = activity().jobs ?? [];

    // Then - the sample has a twenty-second deadline
    expect([job?.name, job?.acts?.bound]).toStrictEqual(['sample', 20]);
}

async function failedProgram(): Promise<void> {
    // Given - the machine refuses to run the sampling program
    const unreachable = new Mode({
        code: 'extension.machine-unreachable',
        repair: 'start it',
        type: 'failed',
        when: 'the machine did not answer in time',
    });
    const failing = (): never => {
        throw unreachable.because('dev', new Error('system.interrupted'));
    };
    const machine = new Proxy(newMachine('dev', probe), {
        get: (target, key): unknown => (key === 'run' ? failing : Reflect.get(target, key)),
    });

    const why = await kernel
        .read(background(), machine)
        .then(() => '')
        .catch((error: unknown) => (error instanceof Error ? error.message : ''));

    // Then - the user sees which program did not answer without an internal failure code
    expect(why).toBe('`/bin/sh` did not answer: the machine did not answer in time');
}
