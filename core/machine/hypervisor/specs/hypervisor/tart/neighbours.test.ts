import type { Command, Ran } from '../../../../../engine/system/contract/local.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { createTart } from '../../../internal/infrastructure/tart/own.ts';
import { disk } from '../__setup__/disk.adapter.ts';
import { binary, configured, data, guests } from '../__setup__/places.ts';
import { hosting } from '../__setup__/told.ts';
import { Runner, words } from '../../__setup__/runner.adapter.ts';

const context = background();

// value: the table `/usr/sbin/arp -anl -i en1` printed on the Mac mini on 2026-12-07, after a guest of hardware address
// be:ef:c2:fe:54:e8 was booted onto the network then stopped (`toolkit/t0/mf-day-m2-proof.txt`), with an entry of
// the same guest alive, written without the zeros its octets lead with as `arp` writes them, and one of another guest.
const table = [
    'Neighbor                Linklayer Address Expire(O) Expire(I)          Netif Refs Prbs',
    '169.254.16.219          ec:b5:fa:9e:7c:f3 expired   2m41s          en1    2',
    '192.168.1.1             be:ef:c2:fe:54:e8 expired   expired        en1    1',
    '192.168.1.42            be:ef:c2:fe:54:e8 1m22s     18m3s          en1    2',
    '192.168.1.43            be:ef:c2:fe:54:e8 (none)    (none)         en1',
    '192.168.1.50            (incomplete)      (none)    (none)         en1',
    '192.168.1.52            3e:38:be:a:66:f3  expired   expired        en1    1',
    '192.168.1.60            be:ef:c2:fe:5:e8  45s       expired        en1    2',
    '192.168.1.254           6c:15:db:c3:84:1c 2m9s      2m9s           en1    1',
    '',
].join('\n');

// value: a Mac whose `arp` answers what it is told, and whose `tart` lists nothing; a guest dev whose configuration
// holds the hardware address given.
async function mac(arp: (command: Command) => Ran, address = 'be:ef:c2:fe:54:e8') {
    const runner = new Runner({ [binary]: { says: '[]' }, '/usr/sbin/arp': { answers: arp } });
    const folder = await disk();
    const technology = createTart(runner, data, binary, hosting).reads(
        folder.lay(configured('dev'), `{"os":"darwin","macAddress":"${address}"}`, 0o600).files,
    );
    return { runner, technology };
}

describe('neighbours', () => {
    test("the neighbours of a guest are the system's own table on the interface it is bridged onto, its own hardware address alone, each with the time it has left", async () => {
        // Given - a Mac whose table is the one read on the mini
        const { runner, technology } = await mac(() => ({ errors: '', exit: 0, output: table }));

        // When - the neighbours of dev on en1 are read
        const read = await technology.neighbours(context, 'dev', 'en1');

        // Then - its entries alone, the longer of the two times each has left in seconds, none for one expired or
        // permanent; the system's own arp run by its path with the PATH of the system's folders alone
        expect([
            read,
            words(runner.asked()),
            runner.asked().map((command) => command.env),
        ]).toStrictEqual([
            [
                { address: '192.168.1.1', expires: 0 },
                { address: '192.168.1.42', expires: 1083 },
                { address: '192.168.1.43', expires: 0 },
            ],
            [['/usr/sbin/arp', '-anl', '-i', 'en1']],
            [['PATH=/usr/bin:/bin:/usr/sbin:/sbin', `TART_HOME=${guests}`]],
        ]);
    });

    test('a hardware address written with the zeros its octets lead with is the one arp writes without them', async () => {
        // Given - a guest whose configuration writes its address 0a:0b:00:fe:05:e8, and a table that writes it a:b:0:fe:5:e8
        const { technology } = await mac(
            () => ({
                errors: '',
                exit: 0,
                output: `${table.split('\n')[0] ?? ''}\n10.0.0.5                a:b:0:fe:5:e8     3m        3m             en0    1\n`,
            }),
            '0a:0b:00:fe:05:e8',
        );

        // When - its neighbours on en0 are read
        const read = await technology.neighbours(context, 'dev', 'en0');

        // Then - its one entry, three minutes left
        expect(read).toStrictEqual([{ address: '10.0.0.5', expires: 180 }]);
    });

    test('a table arp cannot read, or a guest whose configuration holds no hardware address, is a failure that says why', async () => {
        // Given - an arp that refuses the interface, and a guest with no hardware address
        const { technology: refusing } = await mac(() => ({
            errors: 'arp: interface nosuch does not exist\n',
            exit: 1,
            output: '',
        }));
        const { technology: addressless } = await mac(
            () => ({ errors: '', exit: 0, output: table }),
            '',
        );

        // When - each reads the neighbours of dev
        const said = await Promise.all(
            [refusing.neighbours(context, 'dev', 'nosuch'), addressless.neighbours(context, 'dev', 'en1')].map(
                async (read) =>
                    await read.then(
                        () => 'read',
                        (error: unknown) => (error instanceof Error ? error.message : String(error)),
                    ),
            ),
        );

        // Then - each refused, the first with what arp said, the second naming the hardware address it lacks
        expect([said[0]?.includes('arp: interface nosuch does not exist'), said[1]?.includes('hardware address')]).toStrictEqual([
            true,
            true,
        ]);
    });
});
