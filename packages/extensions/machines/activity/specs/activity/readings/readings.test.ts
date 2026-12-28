import { macos, settled, ubuntu } from '@spwn/test/double';

import { hardware } from '../../../__tests__/activity/meter.ts';
import { accepted, said } from '../../../__tests__/activity/said.ts';
import {
    busy,
    disk,
    kernel,
    kernels,
    load,
    macMemory,
    meminfo,
    paged,
    processors,
} from '../../../internal/domain/reading.ts';

describe('readings', () => {
    afterEach(settled);

    test('testTheLoadIsTheFirstAverageBareOrBetweenBraces: a load is read bare on Linux and between braces on a Mac, and what is no load is refused', () => {
        // Given - the load each system says, and what is no load
        const refused = ['', 'busy', '-1.00 0.00 0.00', '{ }'];

        // Then - each is read, and none of the others is
        expect([
            load(said(ubuntu, 'cat /proc/loadavg')),
            load(said(macos, 'sysctl -n vm.loadavg')),
        ]).toStrictEqual([0.52, 1.62]);
        expect(accepted(refused, load)).toStrictEqual([]);
    });

    test('testTheProcessorsAreOneWholeNumberOfAtLeastOne: a count is one whole number of at least one', () => {
        // Given - what is no count
        const refused = ['', '0', 'two'];

        // Then - each system's is read, and none of the others is
        expect([
            processors(said(ubuntu, 'nproc')),
            processors(said(macos, 'sysctl -n hw.ncpu')),
        ]).toStrictEqual([2, 8]);
        expect(accepted(refused, processors)).toStrictEqual([]);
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
        expect(cases.map((one) => busy(one.load, one.processors))).toStrictEqual(
            cases.map((one) => one.busy),
        );
    });

    test('testTheMemoryOfLinuxIsAllOfItLessWhatTheSystemCouldHand: the memory of Linux is all of it less what it could hand a program', () => {
        // Given - what is no memory
        const refused = [
            '',
            'MemTotal: 0 kB\nMemAvailable: 0 kB\n',
            'MemTotal: 10 kB\n',
            'MemTotal: 10 kB\nMemAvailable: 20 kB\n',
        ];

        // Then - what Ubuntu says is read, and what is none is refused
        expect(meminfo(said(ubuntu, 'cat /proc/meminfo'))).toStrictEqual({
            total: 4_021_804 * 1024,
            used: (4_021_804 - 3_145_728) * 1024,
        });
        expect(accepted(refused, meminfo)).toStrictEqual([]);
    });

    test('testTheMemoryOfAMacIsAllOfItLessThePagesItCouldHand: the memory of a Mac is all of it less the pages it could hand a program', () => {
        // Given - what a Mac says of its memory, and what is no memory
        const { memory } = hardware(macos);
        const refused = [
            '',
            '100\n10\n1\n2\n3\n',
            '0\n10\n0\n0\n0\n0\n',
            '100\n0\n1\n0\n0\n0\n',
            '100\n10\n11\n0\n0\n0\n',
            '100\n10\n-1\n0\n0\n0\n',
        ];

        // When - it is read
        const size = paged(said(macos, `sysctl -n ${macMemory.join(' ')}`));

        // Then - it is read, every page it could hand counts, and what is none is refused
        expect(size).toStrictEqual({
            total: memory?.total,
            used: (memory?.total ?? 0) - (memory?.available ?? 0),
        });
        expect([paged('100\n10\n1\n2\n3\n4\n'), accepted(refused, paged)]).toStrictEqual([
            { total: 100, used: 0 },
            [],
        ]);
    });

    test('testTheDiskIsTheSizeAndAllThatIsNotFree: the disk is the size and what is not free of the last line `df -Pk` prints', () => {
        // Given - what is no disk
        const refused = [
            '',
            '/dev/root 10 5 5 50% /',
            'Filesystem\n/dev/root 0 0 0 0% /',
            'Filesystem\n/dev/root 10 20 0 100% /',
        ];

        // When - what each system says of its root is read
        const got = [ubuntu, macos].map((system) => disk(said(system, 'df -Pk /')));
        const shared = disk('Filesystem\n/dev/disk3s5 1000 400 100 80% /');

        // Then - each is read, and what is none is refused
        const want = { total: 30_298_176 * 1024, used: 4_862_140 * 1024 };
        expect([got, accepted(refused, disk)]).toStrictEqual([[want, want], []]);

        // Then - what the other volumes of a Mac hold is used too
        expect(shared).toStrictEqual({ total: 1000 * 1024, used: 900 * 1024 });
    });

    test('testAKernelIsToldByTheNameUnameSays: a kernel is told by the name `uname -s` says, and a name no meter reads is not read', () => {
        // Given - the names two kernels say, and one no meter reads
        const names = ['Linux\n', 'Darwin\n'];

        // Then - Linux and Darwin are read, and FreeBSD is not
        expect([names.map(kernel), accepted(['FreeBSD\n'], kernel)]).toStrictEqual([
            ['linux', 'macos'],
            [],
        ]);
    });

    test('testEachSystemSaysItsKernelAndWhatItMoved: what each system says of its kernel reads back as its ground reports it', () => {
        // Given - each system and its ground
        const got = [ubuntu, macos].map((system) => kernel(said(system, 'uname -s')));

        // Then - the kernel read is the one the ground names
        expect(got.map(String)).toStrictEqual(
            [ubuntu, macos].map((system) => String(kernels.get(hardware(system).kernel ?? ''))),
        );
    });
});
