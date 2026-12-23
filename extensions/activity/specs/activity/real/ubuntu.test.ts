import { diskstats, netDev } from '../../../internal/domain/counts.ts';
import { disk, load, meminfo } from '../../../internal/domain/reading.ts';

// value: what a real Ubuntu 24.04.5 answered on 2026-12-23, in a container of the release: the head of its memory, its
// load, its disks with the counts a recent kernel adds, its network and its root.
const memory =
    'MemTotal:       24547480 kB\nMemFree:        10694108 kB\nMemAvailable:   22756516 kB\nBuffers:         1090444 kB\n' +
    'Zswap:                 0 kB\nHugePages_Total:       0\nHugepagesize:       2048 kB\n';
const average = '1.80 9.17 8.99 3/465 5857\n';
const disks =
    '   7       0 loop0 11 0 28 0 0 0 0 0 0 0 0 0 0 0 0 0 0\n' +
    ' 253       0 vda 39415825 6168615 1197329647 30539132 46515333 136217922 7960926075 142105501 0 41367709 220604706 31917747 0 128416348059 16351879 8218099 31608193\n' +
    ' 253       1 vda1 39412357 6164944 1196823017 30538294 46514748 136217663 7960523156 142103887 0 48529313 188994041 31917692 0 128413853448 16351859 0 0\n' +
    ' 253      15 vda15 280 3648 32771 93 3 0 3 0 0 32 98 3 0 559851 5 0 0\n' +
    ' 259       0 vda16 1757 16 250294 660 570 251 402812 1585 0 814 2260 52 0 1934760 14 0 0\n';
const network =
    'Inter-|   Receive                                                |  Transmit\n' +
    ' face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed\n' +
    '    lo:       0       0    0    0    0     0          0         0        0       0    0    0    0     0       0          0\n' +
    '  eth0:      90       1    0    0    0     0          0         0       42       1    0    0    0     0       0          0\n';
const root =
    'Filesystem     1024-blocks      Used Available Capacity Mounted on\n' +
    'overlay          241071824 219163100  21892340      91% /\n';

describe('ubuntu', () => {
    test('the memory, the load and the root a real Ubuntu says are read as it means them', () => {
        // Given - the three answers, as they were printed
        const read = [meminfo(memory), load(average), disk(root)];

        // Then - the memory used is what no program could be handed, and the disk is said in bytes
        expect(read).toStrictEqual([
            { total: 24_547_480 * 1024, used: (24_547_480 - 22_756_516) * 1024 },
            1.8,
            { total: 241_071_824 * 1024, used: 219_163_100 * 1024 },
        ]);
    });

    test('a partition a real kernel numbers apart from its disk is not counted again', () => {
        // Given - `vda16`, which the kernel gives another major number than `vda`
        const written = diskstats(disks);

        // Then - the disk alone is counted, and the network leaves the loopback out
        expect([written, netDev(network)]).toStrictEqual([7_960_926_075 * 512, 90]);
    });
});
