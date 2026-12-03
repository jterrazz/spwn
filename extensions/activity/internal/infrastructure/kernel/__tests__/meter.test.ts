import { background, newMachine, systemOf } from '@spwn/core/extensiontest';
import { defineSystem, macos, ubuntu } from '@spwn/test/double';
import type { SystemDefinition } from '@spwn/test/double';

import { meterSuite } from '../../../../specs/gatewaytest/meter.ts';
import * as domain from '../../../domain/work.ts';
import { kernel } from '../meter.ts';

const probe = { name: 'probe', summary: 'a probe' } as const;

function hardware(system: SystemDefinition): NonNullable<SystemDefinition['ground']['hardware']> {
    const held = system.ground.hardware;
    if (held === undefined) {
        throw new Error(`${system.name} holds no hardware`);
    }
    return held;
}

// value: the system whose kernel reports the reading: four processors under the load that keeps them that busy, the
// memory, the disk its data is on, and what it wrote and received.
function reporting(reading: domain.Reading): SystemDefinition {
    const base = reading.system === 'macos' ? macos : ubuntu;
    const disk = { size: reading.disk.total, used: reading.disk.used };
    return defineSystem({
        ...base,
        ground: {
            ...base.ground,
            hardware: {
                ...hardware(base),
                ...(reading.system === 'macos' ? { data: disk } : { root: disk }),
                load: [(reading.busy * 4) / 100, 0, 0],
                memory: { available: reading.memory.total - reading.memory.used, total: reading.memory.total },
                processors: 4,
                received: reading.received,
                written: reading.written,
            },
        },
    });
}

describe('meter', () => {
    meterSuite('testTheMeterReadsWhatTheKernelOfEachSystemReports', (reading, silent) => {
        const machine = newMachine('dev', probe).on(systemOf(reporting(reading)));
        return { machine: silent ? machine.unplug() : machine, meter: kernel };
    });

    test('testEachSystemIsAskedByItsOwnPrograms: a Linux machine is never asked what only a Mac answers, and a Mac that has `nproc` on its path is still asked as a Mac', async () => {
        // Given - Ubuntu, a Mac, and a Mac with `nproc` on its path
        const mac =
            'uname -s, sysctl -n hw.ncpu, sysctl -n vm.loadavg, sysctl -n hw.memsize hw.pagesize vm.page_free_count vm.page_speculative_count vm.page_pageable_external_count vm.page_purgeable_count, df -Pk /System/Volumes/Data, ioreg -r -c IOBlockStorageDriver -k Statistics, netstat -ib';
        const withNproc = defineSystem({ ...macos, programs: [...macos.programs, 'nproc'] });
        const each = [
            {
                named: 'ubuntu',
                ran: 'uname -s, nproc, cat /proc/loadavg, cat /proc/meminfo, df -Pk /, cat /proc/diskstats, cat /proc/net/dev',
                system: ubuntu,
            },
            { named: 'a mac', ran: mac, system: macos },
            { named: 'a mac with nproc on its path', ran: mac, system: withNproc },
        ];

        // When - each is read
        const got = [];
        for (const one of each) {
            const machine = newMachine('dev', probe).on(systemOf(one.system));
            const reading = await kernel.read(background(), machine);
            got.push({
                named: one.named,
                ran: machine.ran.join(', '),
                system: reading.system,
            });
        }

        // Then - each ran its own programs and is read as its kernel says
        expect(got).toStrictEqual(
            each.map((one) => ({
                named: one.named,
                ran: one.ran,
                system: domain.kernels.get(hardware(one.system).kernel ?? ''),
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
        const said = await kernel.read(background(), machine).then(
            () => '',
            (error: unknown) => (error instanceof Error ? error.message : String(error)),
        );

        // Then - it is not read, for the first program, and nothing else was asked
        expect(said).toBe('`uname -s` answered exit 127');
        expect(machine.ran.length).toBeLessThanOrEqual(1);
    });
});
