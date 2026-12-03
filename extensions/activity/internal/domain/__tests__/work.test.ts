import { macos, ubuntu } from '@spwn/test/double';
import type { SystemDefinition } from '@spwn/test/double';
import { systemOf } from '@spwn/core/extensiontest';

import * as domain from '../work.ts';

// value: what a program prints on a fresh machine of the system, as its model answers it.
function said(system: SystemDefinition, argv: string): string {
    const answer = systemOf(system)
        .boot()
        .run(argv.split(' ').filter((word) => word !== ''));
    if (answer.exit !== 0) {
        throw new Error(`${argv} on ${system.name}: exit ${String(answer.exit)}`);
    }
    return answer.stdout;
}

function refuses(read: () => unknown): boolean {
    try {
        read();
        return false;
    } catch {
        return true;
    }
}

function hardware(system: SystemDefinition): NonNullable<SystemDefinition['ground']['hardware']> {
    const held = system.ground.hardware;
    if (held === undefined) {
        throw new Error(`${system.name} holds no hardware`);
    }
    return held;
}

describe('work', () => {
    test('testTheLoadIsTheFirstAverageBareOrBetweenBraces: a load is read bare on Linux and between braces on a Mac, and what is no load is refused', () => {
        // Given - the load each system says, and what is no load
        const linux = said(ubuntu, 'cat /proc/loadavg');
        const mac = said(macos, 'sysctl -n vm.loadavg');
        const refused = ['', 'busy', '-1.00 0.00 0.00', '{ }'];

        // Then - each is read, and none of the others is
        expect(domain.load(linux)).toBe(0.52);
        expect(domain.load(mac)).toBe(1.62);
        expect(refused.filter((one) => !refuses(() => domain.load(one)))).toStrictEqual([]);
    });

    test('testTheProcessorsAreOneWholeNumberOfAtLeastOne: a count is one whole number of at least one', () => {
        // Given - the counts each system says, and what is none
        const refused = ['', '0', 'two'];

        // Then - each is read, and none of the others is
        expect(domain.processors(said(ubuntu, 'nproc'))).toBe(2);
        expect(domain.processors(said(macos, 'sysctl -n hw.ncpu'))).toBe(8);
        expect(refused.filter((one) => !refuses(() => domain.processors(one)))).toStrictEqual([]);
    });

    test('testBusyIsTheShareOfTheProcessorsTheLoadKeeps: how busy a machine is, is its load over its processors in whole percent', () => {
        // Given - loads and processors
        const cases = [
            { busy: 50, load: 1, processors: 2 },
            { busy: 150, load: 6.01, processors: 4 },
            { busy: 0, load: 0, processors: 8 },
            { busy: 26, load: 0.52, processors: 2 },
        ];

        // Then - each is the share
        expect(cases.map((one) => domain.busy(one.load, one.processors))).toStrictEqual(
            cases.map((one) => one.busy),
        );
    });

    test('testTheMemoryOfLinuxIsAllOfItLessWhatTheSystemCouldHand: the memory of Linux is all of it less what it could hand a program', () => {
        // Given - what Ubuntu says of its memory, and what is no memory
        const size = domain.meminfo(said(ubuntu, 'cat /proc/meminfo'));
        const refused = [
            '',
            'MemTotal: 0 kB\nMemAvailable: 0 kB\n',
            'MemTotal: 10 kB\n',
            'MemTotal: 10 kB\nMemAvailable: 20 kB\n',
        ];

        // Then - it is read, and what is none is refused
        expect(size).toStrictEqual({ total: 4_021_804 * 1024, used: (4_021_804 - 3_145_728) * 1024 });
        expect(refused.filter((one) => !refuses(() => domain.meminfo(one)))).toStrictEqual([]);
    });

    test('testTheMemoryOfAMacIsAllOfItLessThePagesItCouldHand: the memory of a Mac is all of it less the pages it could hand a program', () => {
        // Given - what a Mac says of its memory, and what is no memory
        const size = domain.paged(said(macos, `sysctl -n ${domain.macMemory.join(' ')}`));
        const memory = hardware(macos).memory;
        const refused = [
            '',
            '100\n10\n1\n2\n3\n',
            '0\n10\n0\n0\n0\n0\n',
            '100\n0\n1\n0\n0\n0\n',
            '100\n10\n11\n0\n0\n0\n',
            '100\n10\n-1\n0\n0\n0\n',
        ];

        // Then - it is read, every page it could hand counts, and what is none is refused
        expect(size).toStrictEqual({
            total: memory?.total,
            used: (memory?.total ?? 0) - (memory?.available ?? 0),
        });
        expect(domain.paged('100\n10\n1\n2\n3\n4\n')).toStrictEqual({ total: 100, used: 0 });
        expect(refused.filter((one) => !refuses(() => domain.paged(one)))).toStrictEqual([]);
    });

    test('testTheDiskIsTheSizeAndTheUseOfTheLastLine: the disk is the size and the use of the last line `df -Pk` prints', () => {
        // Given - what each system says of its root, and what is no disk
        const refused = [
            '',
            '/dev/root 10 5 5 50% /',
            'Filesystem\n/dev/root 0 0 0 0% /',
            'Filesystem\n/dev/root 10 20 0 100% /',
        ];

        // Then - each is read, and what is none is refused
        expect(
            [ubuntu, macos].map((system) => domain.disk(said(system, 'df -Pk /'))),
        ).toStrictEqual([
            { total: 30_298_176 * 1024, used: 4_862_140 * 1024 },
            { total: 30_298_176 * 1024, used: 4_862_140 * 1024 },
        ]);
        expect(refused.filter((one) => !refuses(() => domain.disk(one)))).toStrictEqual([]);
    });

    test('testASampleIsDueOnceTheLastIsOldEnough: a sample is due from the sixtieth second after the last, and not before', () => {
        // Then - it is not due at 59 seconds, it is at 60, and the first is always due
        expect([domain.due(100, 159, 60), domain.due(100, 160, 60), domain.due(0, 1000, 60)]).toStrictEqual([
            false,
            true,
            true,
        ]);
    });

    test('testASpanCountsBackFromTheNewestSample: six minutes back from the newest holds what is younger than six minutes, the newest included', () => {
        // Then - the newest is within, the younger is, and the one exactly six minutes old is not
        expect([
            domain.within(1000, 1000, 360),
            domain.within(641, 1000, 360),
            domain.within(640, 1000, 360),
        ]).toStrictEqual([true, true, false]);
    });

    test('testTheSummaryIsThePeakAndTheMeanAndNothingWithoutASample: the peak and the mean, and neither with no sample', () => {
        // Then - they are said for samples, and not for none
        expect(domain.summary([20, 90, 41])).toStrictEqual({ mean: 50, peak: 90 });
        expect(domain.summary([])).toBeUndefined();
    });

    test('testOverloadedIsThreeSamplesReadInARowOverTheLimit: three samples in a row, each read, over the limit', () => {
        // Given - histories and what they say of the machine
        const cases: readonly { readonly busy: readonly (number | undefined)[]; readonly overloaded: boolean }[] = [
            { busy: [95, 96, 97], overloaded: true },
            { busy: [10, 95, 96, 97], overloaded: true },
            { busy: [95, 96, 90], overloaded: false },
            { busy: [95, 20, 97, 98], overloaded: false },
            { busy: [95, 96], overloaded: false },
            { busy: [95, undefined, 97, 98], overloaded: false },
            { busy: [95, 96, undefined], overloaded: false },
        ];

        // Then - each is judged over 90
        expect(cases.map((one) => domain.overloaded(one.busy, 90))).toStrictEqual(
            cases.map((one) => one.overloaded),
        );
    });

    test('testAKernelIsToldByTheNameUnameSays: a kernel is told by the name `uname -s` says, and a name no meter reads is not read', () => {
        // Then - Linux and Darwin are read, and FreeBSD is not
        expect([domain.kernel('Linux\n'), domain.kernel('Darwin\n')]).toStrictEqual(['linux', 'macos']);
        expect(refuses(() => domain.kernel('FreeBSD\n'))).toBe(true);
    });

    test('testWhatTheDisksOfLinuxWroteIsCountedOncePerDisk: a loop device, a device the mapper makes and a partition counted again in its disk are left out', () => {
        // Given - a listing of devices, and torn ones
        const listed =
            '   7       0 loop0 1 0 1 1 1 0 999 1 0 1 1 0 0 0 0 0 0\n' +
            '   8       0 sda 1 0 1 1 1 0 4 1 0 1 1 0 0 0 0 0 0\n' +
            '   8       1 sda1 1 0 1 1 1 0 4 1 0 1 1 0 0 0 0 0 0\n' +
            ' 259       0 nvme0n1 1 0 1 1 1 0 2 1 0 1 1 0 0 0 0 0 0\n' +
            ' 259       1 nvme0n1p1 1 0 1 1 1 0 2 1 0 1 1 0 0 0 0 0 0\n' +
            ' 252       0 dm-0 1 0 1 1 1 0 6 1 0 1 1 0 0 0 0 0 0\n';
        const torn = ['', '   8       0 sda 1 0 1', '   8       0 sda 1 0 1 1 1 0 many 1 0 1 1'];

        // Then - the disks alone are counted, and a torn line is refused
        expect(domain.diskstats(listed)).toBe(6 * 512);
        expect(torn.filter((one) => !refuses(() => domain.diskstats(one)))).toStrictEqual([]);
    });

    test('testWhatTheNetworkOfLinuxReceivedLeavesTheLoopbackOut: the network of Linux received is the sum over its interfaces but the loopback', () => {
        // Given - a table, and torn ones
        const listed =
            'Inter-|   Receive\n face |bytes    packets\n    lo:  9999 1 0\n  eth0:100 1 0\n  wlan0: 23 1 0\n';
        const torn = ['Inter-|\n face |\n', '  eth0: many 1 0\n'];

        // Then - the loopback is left out, and a torn table is refused
        expect(domain.netDev(listed)).toBe(123);
        expect(torn.filter((one) => !refuses(() => domain.netDev(one)))).toStrictEqual([]);
    });

    test('testWhatTheNetworkOfAMacReceivedIsReadFromItsLinks: the rows of an address repeat the link and are not counted, and a link with no address is read by the same column from the end', () => {
        // Given - a table of links and addresses
        const listed =
            'Name  Mtu   Network       Address            Ipkts Ierrs     Ibytes    Opkts Oerrs     Obytes  Coll\n' +
            'lo0   16384 <Link#1>                          4000     0     512000     4000     0     512000     0\n' +
            'en0   1500  <Link#11>   3c:22:fb:00:00:01   900000     0        100   300000     0   41943040     0\n' +
            'en0   1500  192.168.1     192.168.1.20      900000     -        100   300000     -   41943040     -\n' +
            'utun0 1380  <Link#20>                            5     0         23        5     0         10     0\n';

        // Then - the links are summed but the loopback, and a table with no link is refused
        expect(domain.netstat(listed)).toBe(123);
        expect(refuses(() => domain.netstat('Name  Mtu   Network\n'))).toBe(true);
    });

    test('testWhatTheDisksOfAMacWroteIsTheSumOfItsDrivers: the disks of a Mac wrote the sum of the bytes each driver wrote', () => {
        // Given - the statistics of two drivers, and torn ones
        const listed =
            '"Statistics" = {"Bytes (Write)"=100,"Bytes (Read)"=7}\n"Statistics" = {"Bytes (Read)"=7,"Bytes (Write)"=23}';
        const torn = ['', '"Bytes (Write)"=', '"Bytes (Write)"=x'];

        // Then - the drivers are summed, and a torn listing is refused
        expect(domain.ioreg(listed)).toBe(123);
        expect(torn.filter((one) => !refuses(() => domain.ioreg(one)))).toStrictEqual([]);
    });

    test('testARateIsTheMovePerSecondAndNoneWhenTheCountWentBack: a rate is the move per second in megabytes to a tenth, and none when the count went back, never a zero', () => {
        // Then - the move is the rate, no move is a zero rate, and no time or a count gone back gives none
        expect(domain.rate(0, 126_000_000, 60)).toBe(2.1);
        expect(domain.rate(5, 5, 60)).toBe(0);
        expect([domain.rate(0, 100, 0), domain.rate(900, 100, 60)]).toStrictEqual([undefined, undefined]);
    });

    test('testEachSystemSaysItsKernelAndWhatItMoved: what each system\'s programs print of its kernel, its disks and its network reads back as its ground reports it', () => {
        // Given - each system, with the programs that say what it moved
        const each = [
            { read: [domain.diskstats, domain.netDev], said: ['cat /proc/diskstats', 'cat /proc/net/dev'], system: ubuntu },
            {
                read: [domain.ioreg, domain.netstat],
                said: ['ioreg -r -c IOBlockStorageDriver -k Statistics', 'netstat -ib'],
                system: macos,
            },
        ] as const;

        // When - each is read back
        const got = each.map((one) => ({
            kernel: domain.kernel(said(one.system, 'uname -s')),
            received: one.read[1](said(one.system, one.said[1])),
            written: one.read[0](said(one.system, one.said[0])),
        }));

        // Then - it is what the ground says
        expect(got).toStrictEqual(
            each.map((one) => ({
                kernel: domain.kernels.get(hardware(one.system).kernel ?? ''),
                received: hardware(one.system).received,
                written: hardware(one.system).written,
            })),
        );
    });
});
