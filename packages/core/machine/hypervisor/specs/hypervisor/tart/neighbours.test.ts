import type { Command, Ran } from '../../../../../engine/system/contract/local.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { Runner, words } from '../../../__tests__/environment/runner.adapter.ts';
import type { Program } from '../../../__tests__/environment/runner.adapter.ts';
import { disk } from '../../../__tests__/hypervisor/disk.adapter.ts';
import { binary, configured, data, guests } from '../../../__tests__/hypervisor/places.ts';
import { hosting } from '../../../__tests__/hypervisor/told.ts';
import { createTart } from '../../../internal/infrastructure/tart/own.ts';

const context = background();

// value: the table `/usr/sbin/arp -anl -i en1` printed on the Mac mini on 2026-12-07, after a guest of hardware address
// be:ef:c2:fe:54:e8 was booted onto the network then stopped, with an entry of the same guest alive, written without
// the zeros its octets lead with as `arp` writes them, and one of another guest.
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

// value: a Mac whose `arp` answers what it is told, whose `ping` ends as it is told, and whose `tart` lists nothing; a
// guest dev whose configuration holds the hardware address given.
async function mac(
    arp: (command: Command) => Ran,
    address = 'be:ef:c2:fe:54:e8',
    ping: Program = {},
) {
    const runner = new Runner({
        [binary]: { says: '[]' },
        '/sbin/ping': ping,
        '/usr/sbin/arp': { answers: arp },
    });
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

        // Then - its entries alone, each the longer of its times left; the system's arp, by its path, on a bare PATH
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
            [
                refusing.neighbours(context, 'dev', 'nosuch'),
                addressless.neighbours(context, 'dev', 'en1'),
            ].map(
                async (read) =>
                    await read
                        .then(() => 'read')
                        .catch((error: unknown) =>
                            error instanceof Error ? error.message : String(error),
                        ),
            ),
        );

        // Then - each refused, the first with what arp said, the second naming the hardware address it lacks
        expect([
            said[0]?.includes('arp: interface nosuch does not exist'),
            said[1]?.includes('hardware address'),
        ]).toStrictEqual([true, true]);
    });

    test("a probe of a kept address is one ping of the system's own, bounded, out of the interface the guest is bridged onto: an answer or none is no failure", async () => {
        // Given - a Mac whose ping is answered, and one whose ping hears no answer
        const { runner, technology } = await mac(() => ({ errors: '', exit: 0, output: table }));
        const { technology: unanswered } = await mac(
            () => ({ errors: '', exit: 0, output: table }),
            undefined,
            { exits: 2 },
        );

        // When - each probes 192.168.1.42 on en1
        await technology.probe(context, 'en1', '192.168.1.42');
        await unanswered.probe(context, 'en1', '192.168.1.42');

        // Then - one echo, numbers alone, two seconds at most, bound to en1; the system's ping, by its path, on a bare PATH
        expect([words(runner.asked()), runner.asked().map((command) => command.env)]).toStrictEqual(
            [
                [['/sbin/ping', '-n', '-q', '-c', '1', '-t', '2', '-b', 'en1', '192.168.1.42']],
                [['PATH=/usr/bin:/bin:/usr/sbin:/sbin', `TART_HOME=${guests}`]],
            ],
        );
    });

    test('a probe of a word that is no address is refused before anything runs, and a ping that could not run as asked is a failure that says why', async () => {
        // Given - a Mac whose ping refuses its words, and one whose ping would answer
        const { technology: refusing } = await mac(
            () => ({ errors: '', exit: 0, output: '' }),
            undefined,
            {
                exits: 64,
                fails: 'ping: invalid option -- b\n',
            },
        );
        const { runner, technology } = await mac(() => ({ errors: '', exit: 0, output: '' }));

        // When - the first probes an address, the second words that are none
        const said = await Promise.all(
            [
                refusing.probe(context, 'en1', '192.168.1.42'),
                technology.probe(context, 'en1', '-f'),
                technology.probe(context, 'en1', '192.168.1.42 -f'),
                technology.probe(context, '-f', '192.168.1.42'),
            ].map(
                async (probe) =>
                    await probe
                        .then(() => 'probed')
                        .catch((error: unknown) =>
                            error instanceof Error ? error.message : String(error),
                        ),
            ),
        );

        // Then - each refused, the first with what ping said; nothing run for the words that are none
        expect([
            said[0]?.includes('ping: invalid option -- b'),
            said.slice(1).every((one) => one !== 'probed'),
            runner.asked(),
        ]).toStrictEqual([true, true, []]);
    });
});
