import { background, newMachine } from '@spwn/core/engine/extensiontest';
import { systemOf } from '@spwn/core/engine/extensiontest/systems';
import { defineSystem, macos, settled, ubuntu } from '@spwn/test/double';

import { kernels } from '../../../internal/domain/reading.ts';
import { kernel } from '../../../internal/infrastructure/kernel/meter.ts';
import { hardware, readEach, readings, reporting, silence } from '../__setup__/meter.ts';
import type { Open } from '../__setup__/meter.ts';

const probe = { name: 'probe', summary: 'a probe' } as const;

const open: Open = (reading, silent) => {
    const machine = newMachine('dev', probe).on(systemOf(reporting(reading)));
    return { machine: silent ? machine.unplug() : machine, meter: kernel };
};

const mac =
    'uname -s, sysctl -n hw.ncpu, sysctl -n vm.loadavg, sysctl -n hw.memsize hw.pagesize vm.page_free_count vm.page_speculative_count vm.page_pageable_external_count vm.page_purgeable_count, df -Pk /System/Volumes/Data, ioreg -r -c IOBlockStorageDriver -k Statistics, netstat -ib';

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
        expect(why).toBe('`uname -s` did not answer: the machine does not answer');
    });

    test('testEachSystemIsAskedByItsOwnPrograms: a Linux machine is never asked what only a Mac answers, and a Mac that has `nproc` on its path is still asked as a Mac', async () => {
        // Given - Ubuntu, a Mac, and a Mac with `nproc` on its path
        const withNproc = defineSystem({ ...macos, programs: [...macos.programs, 'nproc'] });
        const linux =
            'uname -s, nproc, cat /proc/loadavg, cat /proc/meminfo, df -Pk /, cat /proc/diskstats, cat /proc/net/dev';
        const each = [
            { ran: linux, system: ubuntu },
            { ran: mac, system: macos },
            { ran: mac, system: withNproc },
        ];

        // When - each is read
        const got: { ran: string; system: string }[] = [];
        for (const one of each) {
            const machine = newMachine('dev', probe).on(systemOf(one.system));
            const reading = await kernel.read(background(), machine);
            got.push({ ran: machine.ran.join(', '), system: reading.system });
        }

        // Then - each ran its own programs and is read as its kernel says
        expect(got).toStrictEqual(
            each.map((one) => ({
                ran: one.ran,
                system: String(kernels.get(hardware(one.system).kernel ?? '')),
            })),
        );
    });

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
        const machine = newMachine('dev', probe).on(systemOf(system));

        // When - it is read
        const reading = await kernel.read(background(), machine);

        // Then - its disk is its data volume
        expect(reading.disk).toStrictEqual({ total: 500 * 2 ** 30, used: 300 * 2 ** 30 });
    });

    test('testAMachineThatDoesNotSayItsKernelIsNotRead: a machine that does not say its kernel is not read, for that reason, and is asked nothing more', async () => {
        // Given - a machine that answers nothing
        const machine = newMachine('dev', probe);

        // When - it is read
        const why = await kernel.read(background(), machine).then(
            () => '',
            (error: unknown) => (error instanceof Error ? error.message : String(error)),
        );

        // Then - it is not read, for the first program, and nothing else was asked
        expect({ ran: machine.ran.length <= 1, why }).toStrictEqual({
            ran: true,
            why: '`uname -s` answered exit 127',
        });
    });
});
