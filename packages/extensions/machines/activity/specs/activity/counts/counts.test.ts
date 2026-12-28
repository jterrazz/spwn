import { macos, settled, ubuntu } from '@spwn/test/double';

import { hardware } from '../../../__tests__/activity/meter.ts';
import { accepted, said } from '../../../__tests__/activity/said.ts';
import { diskstats, ioreg, netDev, netstat } from '../../../internal/domain/counts.ts';

describe('counts', () => {
    afterEach(settled);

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
        expect([diskstats(listed), accepted(torn, diskstats)]).toStrictEqual([6 * 512, []]);
    });

    test('testWhatTheNetworkOfLinuxReceivedLeavesTheLoopbackOut: the network of Linux received is the sum over its interfaces but the loopback', () => {
        // Given - a table, and torn ones
        const listed =
            'Inter-|   Receive\n face |bytes    packets\n    lo:  9999 1 0\n  eth0:100 1 0\n  wlan0: 23 1 0\n';
        const torn = ['Inter-|\n face |\n', '  eth0: many 1 0\n'];

        // Then - the loopback is left out, and a torn table is refused
        expect([netDev(listed), accepted(torn, netDev)]).toStrictEqual([123, []]);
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
        expect([netstat(listed), accepted(['Name  Mtu   Network\n'], netstat)]).toStrictEqual([
            123,
            [],
        ]);
    });

    test('testWhatTheDisksOfAMacWroteIsTheSumOfItsDrivers: the disks of a Mac wrote the sum of the bytes each driver wrote', () => {
        // Given - the statistics of two drivers, and torn ones
        const listed =
            '"Statistics" = {"Bytes (Write)"=100,"Bytes (Read)"=7}\n"Statistics" = {"Bytes (Read)"=7,"Bytes (Write)"=23}';
        const torn = ['', '"Bytes (Write)"=', '"Bytes (Write)"=x'];

        // Then - the drivers are summed, and a torn listing is refused
        expect([ioreg(listed), accepted(torn, ioreg)]).toStrictEqual([123, []]);
    });

    test("testEachSystemSaysItsKernelAndWhatItMoved: what each system's programs print of its disks and its network reads back as its ground reports it", () => {
        // Given - each system, with the programs that say what it moved
        const each = [
            {
                programs: ['cat /proc/diskstats', 'cat /proc/net/dev'],
                system: ubuntu,
                written: diskstats,
                received: netDev,
            },
            {
                programs: ['ioreg -r -c IOBlockStorageDriver -k Statistics', 'netstat -ib'],
                received: netstat,
                system: macos,
                written: ioreg,
            },
        ];

        // When - each is read back
        const got = each.map((one) => ({
            received: one.received(said(one.system, one.programs[1] ?? '')),
            written: one.written(said(one.system, one.programs[0] ?? '')),
        }));

        // Then - it is what the ground says
        expect(got).toStrictEqual(
            each.map((one) => ({
                received: hardware(one.system).received,
                written: hardware(one.system).written,
            })),
        );
    });
});
