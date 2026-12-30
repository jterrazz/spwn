import { background } from '../../../../../kernel/confirmation/context.ts';
import { code } from '../../../__tests__/environment/contract.ts';
import { Technology } from '../../../__tests__/environment/technology.adapter.ts';
import { Lockdown } from '../../../__tests__/hypervisor/lockdown.adapter.ts';
import { over } from '../../../composition.ts';
import type { Start } from '../../../contract/hypervisor.ts';
import { unbridged } from '../../../contract/modes.ts';

const context = background();

// value: a start onto the network with a lockdown that locks.
function locking(): Start {
    return { lockdown: new Lockdown(), network: 'bridged', shares: [] };
}

// value: a stopped guest leased 192.168.64.5 behind the Mac, its tables of neighbours laid, the first read at its boot.
function guest(
    ...tables: readonly (readonly { address: string; expires: number }[])[]
): Technology {
    const technology = new Technology({ name: 'dev' }).leases('dev', 'behind', '192.168.64.5');
    technology.near.lay('dev', ...tables);
    return technology;
}

describe('fresh', () => {
    test('a restarted engine ages the leases with the clock that recorded the boot', async () => {
        // Given - the first reading after a minute shows exactly the expected decay
        let now = 1_800_000_000_000;
        const technology = guest(
            [{ address: '10.0.0.5', expires: 300 }],
            [{ address: '10.0.0.5', expires: 240 }],
            [{ address: '10.0.0.5', expires: 240 }],
        );
        const first = over(technology, { now: () => now });
        await first.start(context, 'dev', locking());

        // When - the entry still has 240 seconds left another minute later
        const again = over(technology, { now: () => now });
        now += 60_000;
        const aged = await again.located(context, 'dev');
        now += 60_000;
        const renewed = await again.located(context, 'dev');

        // Then - only the renewed address is newer than the boot
        expect([aged, renewed]).toStrictEqual(['', '10.0.0.5']);
    });

    test('after a boot onto the network a guest is located only at an entry of its own address newer than the boot: never a stale one, never its lease behind the Mac', async () => {
        // Given - at its boot, 10.0.0.9 expired and 10.0.0.5 alive; read the same, aged, twice; then 10.0.0.5 answered
        const technology = guest(
            [
                { address: '10.0.0.9', expires: 0 },
                { address: '10.0.0.5', expires: 100 },
            ],
            [
                { address: '10.0.0.9', expires: 0 },
                { address: '10.0.0.5', expires: 100 },
            ],
            [
                { address: '10.0.0.9', expires: 0 },
                { address: '10.0.0.5', expires: 99 },
            ],
            [
                { address: '10.0.0.9', expires: 0 },
                { address: '10.0.0.5', expires: 1200 },
            ],
        );
        const hypervisor = over(technology);
        await hypervisor.start(context, 'dev', locking());
        const before = technology.asked().length;

        // When - it is located three times
        const located = [
            await hypervisor.located(context, 'dev'),
            await hypervisor.located(context, 'dev'),
            await hypervisor.located(context, 'dev'),
        ];

        // Then - none while each entry stood at the boot, then 10.0.0.5; the table read four times, no lease asked
        expect([located, technology.near.reads(), technology.asked().slice(before)]).toStrictEqual([
            ['', '', '10.0.0.5'],
            [
                'neighbours dev en0',
                'neighbours dev en0',
                'neighbours dev en0',
                'neighbours dev en0',
            ],
            [],
        ]);
    });

    test.each([
        [
            'an entry expired at the boot that answered since',
            [{ address: '10.0.0.9', expires: 0 }],
            [{ address: '10.0.0.9', expires: 1150 }],
            '10.0.0.9',
        ],
        [
            'an entry of an address no entry stood at',
            [{ address: '10.0.0.9', expires: 0 }],
            [
                { address: '10.0.0.9', expires: 0 },
                { address: '10.0.0.7', expires: 30 },
            ],
            '10.0.0.7',
        ],
        [
            'an entry that stood alive at the boot and only aged',
            [{ address: '10.0.0.5', expires: 300 }],
            [{ address: '10.0.0.5', expires: 300 }],
            '',
        ],
        [
            'an entry that stood expired and is still expired',
            [{ address: '192.168.1.1', expires: 0 }],
            [{ address: '192.168.1.1', expires: 0 }],
            '',
        ],
        [
            'an entry of an address none stood at, expired',
            [],
            [{ address: '10.0.0.7', expires: 0 }],
            '',
        ],
        ['no entry at all', [], [], ''],
    ])(
        'a guest booted onto the network is located at %s: %p then %p answers %p',
        async (_, atBoot, after, want) => {
            // Given - a guest whose table holds what stood at its boot, then what is read after
            const technology = guest(atBoot, after);
            const hypervisor = over(technology);
            await hypervisor.start(context, 'dev', locking());

            // When - it is located
            const located = await hypervisor.located(context, 'dev');

            // Then - the entry newer than the boot, or none
            expect(located).toBe(want);
        },
    );

    test('a guest whose neighbour table cannot be read at its boot is never booted onto the network, and is stopped', async () => {
        // Given - a guest whose table of neighbours cannot be read
        const technology = guest();
        technology.near.unread('dev');

        // When - it is started onto the network
        const started = await code(over(technology).start(context, 'dev', locking()));

        // Then - unbridged, never booted onto en0, and stopped
        expect([
            started,
            technology.asked().some((said) => said.startsWith('onto ')),
            technology.where('dev'),
        ]).toStrictEqual([unbridged.code, false, '']);
    });

    test("a guest booted onto the network keeps its first fresh address for the boot's life: a table that no longer holds it alive answers it still, after one probe of it", async () => {
        // Given - a fresh 10.0.0.5 after the boot, then a table that lost it, one that holds it expired, one alive again
        const technology = guest(
            [],
            [{ address: '10.0.0.5', expires: 1200 }],
            [],
            [{ address: '10.0.0.5', expires: 0 }],
            [{ address: '10.0.0.5', expires: 1100 }],
        );
        const hypervisor = over(technology);
        await hypervisor.start(context, 'dev', locking());
        const before = technology.asked().length;

        // When - it is located four times
        const located = [
            await hypervisor.located(context, 'dev'),
            await hypervisor.located(context, 'dev'),
            await hypervisor.located(context, 'dev'),
            await hypervisor.located(context, 'dev'),
        ];

        // Then - 10.0.0.5 each time, probed on en0 once where the table lost it and once where it held it expired
        expect([located, technology.asked().slice(before)]).toStrictEqual([
            ['10.0.0.5', '10.0.0.5', '10.0.0.5', '10.0.0.5'],
            ['probe en0 10.0.0.5', 'probe en0 10.0.0.5'],
        ]);
    });

    test('a guest booted onto the network keeps its first fresh address though a newer one appears later in the boot', async () => {
        // Given - a fresh 10.0.0.5, then 10.0.0.7 too, with more time left
        const technology = guest(
            [],
            [{ address: '10.0.0.5', expires: 1200 }],
            [
                { address: '10.0.0.5', expires: 1100 },
                { address: '10.0.0.7', expires: 1200 },
            ],
        );
        const hypervisor = over(technology);
        await hypervisor.start(context, 'dev', locking());

        // When - it is located twice
        const located = [
            await hypervisor.located(context, 'dev'),
            await hypervisor.located(context, 'dev'),
        ];

        // Then - the first, both times
        expect(located).toStrictEqual(['10.0.0.5', '10.0.0.5']);
    });

    test('a start onto the network again forgets the address the last boot kept, and keeps the fresh one of the new boot', async () => {
        // Given - a boot that kept 10.0.0.5, then a start again whose boot leaves 10.0.0.5 expired and answers at 10.0.0.7
        const technology = guest(
            [],
            [{ address: '10.0.0.5', expires: 1200 }],
            [{ address: '10.0.0.5', expires: 0 }],
            [
                { address: '10.0.0.5', expires: 0 },
                { address: '10.0.0.7', expires: 1200 },
            ],
        );
        const hypervisor = over(technology);
        await hypervisor.start(context, 'dev', locking());
        const first = await hypervisor.located(context, 'dev');
        await hypervisor.stop(context, 'dev');
        await hypervisor.start(context, 'dev', locking());

        // When - it is located after the new boot
        const located = await hypervisor.located(context, 'dev');

        // Then - 10.0.0.5 for the first boot, 10.0.0.7 for the second
        expect([first, located]).toStrictEqual(['10.0.0.5', '10.0.0.7']);
    });

    test('an engine opened again over a guest an earlier engine booted onto the network locates it at the address that boot kept, probed directly once the table lost it, never at its lease behind the Mac', async () => {
        // Given - a boot that kept 10.0.0.5 under one engine, then a table that lost it, read by an engine opened again
        const technology = guest([], [{ address: '10.0.0.5', expires: 1200 }], []);
        const earlier = over(technology);
        await earlier.start(context, 'dev', locking());
        const first = await earlier.located(context, 'dev');
        const before = technology.asked().length;

        // When - the engine opened again locates it twice
        const again = over(technology);
        const located = [await again.located(context, 'dev'), await again.located(context, 'dev')];

        // Then - 10.0.0.5 each time, each after one probe of it on en0, and no address asked of the hypervisor
        expect([first, located, technology.asked().slice(before)]).toStrictEqual([
            '10.0.0.5',
            ['10.0.0.5', '10.0.0.5'],
            ['probe en0 10.0.0.5', 'probe en0 10.0.0.5'],
        ]);
    });

    test('an engine opened again before the boot it inherits was answered at a fresh address still waits for one newer than that boot, never an entry that stood at it', async () => {
        // Given - 10.0.0.5 alive at the boot under one engine, then aged, then answered again, read by an engine opened again
        const technology = guest(
            [{ address: '10.0.0.5', expires: 300 }],
            [{ address: '10.0.0.5', expires: 290 }],
            [{ address: '10.0.0.5', expires: 1200 }],
        );
        await over(technology).start(context, 'dev', locking());
        const before = technology.asked().length;

        // When - the engine opened again locates it twice
        const again = over(technology);
        const located = [await again.located(context, 'dev'), await again.located(context, 'dev')];

        // Then - none while the entry only aged, then 10.0.0.5; no lease and no address asked of the hypervisor
        expect([located, technology.asked().slice(before)]).toStrictEqual([['', '10.0.0.5'], []]);
    });

    test('a kept address is answered after one probe of it when the table of neighbours cannot be read: the table is only a hint', async () => {
        // Given - a boot that kept 10.0.0.5, then a table that cannot be read
        const technology = guest([], [{ address: '10.0.0.5', expires: 1200 }]);
        const hypervisor = over(technology);
        await hypervisor.start(context, 'dev', locking());
        const first = await hypervisor.located(context, 'dev');
        technology.near.unread('dev');
        const before = technology.asked().length;

        // When - it is located again
        const located = await hypervisor.located(context, 'dev').catch((error: unknown) => error);

        // Then - 10.0.0.5, after one probe of it on en0
        expect([first, located, technology.asked().slice(before)]).toStrictEqual([
            '10.0.0.5',
            '10.0.0.5',
            ['probe en0 10.0.0.5'],
        ]);
    });

    test.each([
        ['found stopped after its own shutdown', 'halt'],
        ['stopped by the engine', 'stop'],
    ])(
        'a boot onto the network %s is forgotten for good: an engine opened again over a run made by hand reads its lease',
        async (_, ended) => {
            // Given - a boot that kept 10.0.0.5, ended, then a run of dev behind the Mac that no engine made
            const technology = guest([], [{ address: '10.0.0.5', expires: 1200 }]);
            const earlier = over(technology);
            await earlier.start(context, 'dev', locking());
            await earlier.located(context, 'dev');
            if (ended === 'halt') {
                technology.halt('dev');
                await earlier.located(context, 'dev');
            } else {
                await earlier.stop(context, 'dev');
            }
            await technology.boot(context, 'dev', []);

            // When - an engine opened again locates it
            const located = await over(technology).located(context, 'dev');

            // Then - its lease behind the Mac, never the address of the boot that ended
            expect(located).toBe('192.168.64.5');
        },
    );

    test('a guest deleted and made again under its name inherits no boot of its predecessor: an engine opened again reads its own lease', async () => {
        // Given - dev kept 10.0.0.5, powered off, deleted and made again from base by hand, then run behind the Mac
        const technology = new Technology({ name: 'dev' }, { name: 'base' }).leases(
            'dev',
            'behind',
            '192.168.64.5',
        );
        technology.near.lay('dev', [], [{ address: '10.0.0.5', expires: 1200 }]);
        const earlier = over(technology);
        await earlier.start(context, 'dev', locking());
        await earlier.located(context, 'dev');
        technology.halt('dev');
        await technology.delete(context, 'dev');
        await technology.create(context, 'dev', 'base');
        await technology.boot(context, 'dev', []);

        // When - an engine opened again locates it
        const located = await over(technology).located(context, 'dev');

        // Then - its lease behind the Mac, never the address its predecessor's boot kept
        expect(located).toBe('192.168.64.5');
    });

    test('a guest started behind the Mac is located at its lease there, as before any boot onto the network', async () => {
        // Given - a guest booted onto the network once, then started behind the Mac
        const technology = guest([], [{ address: '10.0.0.5', expires: 1200 }]);
        const hypervisor = over(technology);
        await hypervisor.start(context, 'dev', locking());
        await hypervisor.stop(context, 'dev');
        await hypervisor.start(context, 'dev', {
            lockdown: undefined,
            network: 'behind',
            shares: [],
        });

        // When - it is located
        const located = await hypervisor.located(context, 'dev');

        // Then - its lease behind the Mac, read of the hypervisor's lease list
        expect(located).toBe('192.168.64.5');
    });
});
