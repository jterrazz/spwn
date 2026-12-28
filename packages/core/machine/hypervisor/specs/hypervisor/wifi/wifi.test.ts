import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { code } from '../../../__tests__/environment/contract.ts';
import { Technology } from '../../../__tests__/environment/technology.adapter.ts';
import { Lockdown } from '../../../__tests__/hypervisor/lockdown.adapter.ts';
import { over } from '../../../composition.ts';
import type { Start } from '../../../contract/hypervisor.ts';
import { crowded, selfAssigned } from '../../../contract/modes.ts';
import { wirelessIn } from '../../../internal/infrastructure/tart/neighbours.ts';

const context = background();

// value: a start onto the network with a lockdown that locks.
function locking(): Start {
    return { lockdown: new Lockdown(), network: 'bridged', shares: [] };
}

// value: two stopped guests, each leased an address behind the Mac, the Mac's default interface en1.
function two(): Technology {
    return new Technology({ name: 'dev' }, { name: 'bench' })
        .leases('dev', 'behind', '192.168.64.5')
        .leases('bench', 'behind', '192.168.64.6')
        .onto('en1');
}

// value: the same two guests, en1 the Mac's Wi-Fi.
function onWifi(): Technology {
    const technology = two();
    technology.near.wifi.add('en1');
    return technology;
}

// value: the ports `networksetup -listallhardwareports` printed on the Mac mini of 2026-12-11.
const ports = [
    '',
    'Hardware Port: Ethernet',
    'Device: en0',
    'Ethernet Address: 1c:f6:4c:00:00:01',
    '',
    'Hardware Port: Wi-Fi',
    'Device: en1',
    'Ethernet Address: 1c:f6:4c:00:00:02',
    '',
    'Hardware Port: Thunderbolt Bridge',
    'Device: bridge0',
    'Ethernet Address: 36:00:00:00:00:00',
    '',
].join('\n');

describe('wifi', () => {
    test('a second guest asked onto a Wi-Fi interface while another runs bridged there is refused before anything boots', async () => {
        // Given - dev runs bridged onto en1, which is the Mac's Wi-Fi
        const technology = onWifi();
        const hypervisor = over(technology);
        await hypervisor.start(context, 'dev', locking());
        const before = technology.asked().length;

        // When - bench is asked onto the network
        const refused = hypervisor.start(context, 'bench', locking());

        // Then - crowded, naming dev and en1; bench never booted, dev still bridged
        const error = await refused.catch((error_: unknown) => error_);
        expect([
            held(error)?.mode.code,
            held(error)?.error(),
            technology.asked().slice(before),
            technology.where('bench'),
            technology.where('dev'),
        ]).toStrictEqual([
            crowded.code,
            `${crowded.code}: bench: dev already runs bridged onto en1`,
            [],
            '',
            'en1',
        ]);
    });

    test('a second guest asked onto an interface that is not Wi-Fi is booted onto it beside the first', async () => {
        // Given - dev runs bridged onto en1, which is no Wi-Fi
        const technology = two();
        const hypervisor = over(technology);
        await hypervisor.start(context, 'dev', locking());

        // When - bench is asked onto the network
        const started = await code(hypervisor.start(context, 'bench', locking()));

        // Then - both run bridged onto en1
        expect([started, technology.where('dev'), technology.where('bench')]).toStrictEqual([
            '',
            'en1',
            'en1',
        ]);
    });

    test('a guest asked onto the Wi-Fi once the one bridged there stopped is booted onto it', async () => {
        // Given - dev ran bridged onto the Wi-Fi en1, then stopped
        const technology = onWifi();
        const hypervisor = over(technology);
        await hypervisor.start(context, 'dev', locking());
        await hypervisor.stop(context, 'dev');

        // When - bench is asked onto the network
        const started = await code(hypervisor.start(context, 'bench', locking()));

        // Then - bench runs bridged onto en1
        expect([started, technology.where('bench')]).toStrictEqual(['', 'en1']);
    });

    test('a guest an earlier engine bridged onto the Wi-Fi, still running, holds it for an engine opened again: a second guest is refused before anything boots', async () => {
        // Given - dev bridged onto the Wi-Fi en1 by an engine that ended; an engine opened again knows nothing of it
        const technology = onWifi();
        await over(technology).start(context, 'dev', locking());
        const again = over(technology);
        const before = technology.asked().length;

        // When - bench is asked onto the network by the engine opened again
        const error = await again
            .start(context, 'bench', locking())
            .catch((error_: unknown) => error_);

        // Then - crowded, naming dev and en1; bench never booted, dev still bridged
        expect([
            held(error)?.error(),
            technology.asked().slice(before),
            technology.where('bench'),
            technology.where('dev'),
        ]).toStrictEqual([
            `${crowded.code}: bench: dev already runs bridged onto en1`,
            [],
            '',
            'en1',
        ]);
    });

    test('a kept boot whose guest no longer runs holds no Wi-Fi for an engine opened again, and is cleared', async () => {
        // Given - dev bridged onto the Wi-Fi en1 by an engine that ended, then powered off by itself
        const technology = onWifi();
        await over(technology).start(context, 'dev', locking());
        technology.halt('dev');
        const again = over(technology);

        // When - bench is asked onto the network by the engine opened again
        const started = await code(again.start(context, 'bench', locking()));

        // Then - bench runs bridged onto en1, and dev's boot is no longer kept
        expect([
            started,
            technology.where('bench'),
            await technology.kept(context, 'dev'),
        ]).toStrictEqual(['', 'en1', undefined]);
    });

    test('a guest found running on the network as the engine opened counts as bridged onto the Wi-Fi', async () => {
        // Given - dev bridged onto the Wi-Fi by an earlier engine; this one opens with it
        const technology = onWifi().leases('dev', 'bridged', '192.168.1.1');
        await over(technology).start(context, 'dev', locking());
        const hypervisor = over(technology);
        await hypervisor.opened(context, ['dev'], new Lockdown());

        // When - bench is asked onto the network
        const started = await code(hypervisor.start(context, 'bench', locking()));

        // Then - crowded, and bench never booted
        expect([started, technology.where('bench'), technology.where('dev')]).toStrictEqual([
            crowded.code,
            '',
            'en1',
        ]);
    });

    test('a guest booted onto the network seen only at a link-local address newer than its boot is self-assigned, never located there', async () => {
        // Given - at its boot no entry; after it, 169.254.6.195 alone, alive
        const technology = two();
        technology.near.lay('dev', [], [{ address: '169.254.6.195', expires: 1200 }]);
        const hypervisor = over(technology);
        await hypervisor.start(context, 'dev', locking());

        // When - it is located
        const error = await hypervisor.located(context, 'dev').catch((error_: unknown) => error_);

        // Then - self-assigned, naming the address
        expect([held(error)?.mode.code, held(error)?.error()]).toStrictEqual([
            selfAssigned.code,
            `${selfAssigned.code}: dev at 169.254.6.195`,
        ]);
    });

    test('a guest booted onto the network seen at a link-local address and at a lease is located at the lease', async () => {
        // Given - after its boot, 169.254.6.195 with more time left, and 192.168.1.105
        const technology = two();
        technology.near.lay(
            'dev',
            [],
            [
                { address: '169.254.6.195', expires: 1200 },
                { address: '192.168.1.105', expires: 600 },
            ],
        );
        const hypervisor = over(technology);
        await hypervisor.start(context, 'dev', locking());

        // When - it is located
        const located = await hypervisor.located(context, 'dev');

        // Then - the lease
        expect(located).toBe('192.168.1.105');
    });

    test.each([
        ['the port called Wi-Fi', 'en1', true],
        ['an Ethernet port', 'en0', false],
        ['a port of another name', 'bridge0', false],
        ['an interface no port lists', 'en9', false],
    ])('%s is the Wi-Fi: %p is %p', (_, onto, want) => {
        // Given - the ports the Mac mini listed

        // When - the interface is read
        const wireless = wirelessIn(ports, onto);

        // Then - Wi-Fi only for the port called so
        expect(wireless).toBe(want);
    });
});
