import { audience } from '../../../contract/ports.ts';
import { Ports } from '../../../internal/application/ports.ts';
import { address, guestOf, openedOn, servedBy, signedInMac } from '../__setup__/mac.ts';
import { failure, share, shared, unbounded } from '../__setup__/machines.ts';

const guestPort = 9000;
const target = `http://${address}:${String(guestPort)}`;

describe('mac', () => {
    test('testAGuestWithNoTailscaleIsSharedThroughItsMac', async () => {
        // Given - a Linux guest with no Tailscale of its own, on a Mac signed in to a tailnet that serves nothing
        const mac = signedInMac();
        const p = await openedOn(mac);
        const guest = guestOf('dev');

        // When - the guest's port 9000 is shared with the private network
        const answered = shared(await share(p, guest, String(guestPort), audience.private));

        // Then - the Mac serves its first reserved port, proxied to the guest's address, and the link is the Mac's
        expect(answered).toStrictEqual(['9000 private https://mac.tail0.ts.net:40000/']);
        expect(servedBy(mac)).toStrictEqual([`40000 ${target}`]);
    });

    test('testAReservationIsStickyAndTakesTheLowestFreePort', async () => {
        // Given - a Mac serving its first reserved port for something else, a program of its own on its third
        const mac = signedInMac();
        mac.served.set(40_000, { funnel: false, plain: false, target: 'http://127.0.0.1:8000' });
        mac.listening.add(40_002);
        const p = await openedOn(mac);
        const guest = guestOf('dev');

        // When - two ports of the guest are shared, then the first again to the same audience
        await share(p, guest, '9000', audience.private);
        await share(p, guest, '3000', audience.private);
        const again = shared(await share(p, guest, '9000', audience.private));

        // Then - each takes the lowest port nothing serves nor listens on, and the share asked again keeps its own
        expect(again).toStrictEqual([
            '3000 private https://mac.tail0.ts.net:40003/',
            '9000 private https://mac.tail0.ts.net:40001/',
        ]);
        expect(servedBy(mac)).toStrictEqual([
            '40000 http://127.0.0.1:8000',
            `40001 ${target}`,
            `40003 http://${address}:3000`,
        ]);
    });

    test('testAVMHoldsAtMostItsShareAndTheRangeEnds', async () => {
        // Given - a guest of a Mac, and a Mac whose every reserved port is served
        const mac = signedInMac();
        const p = await openedOn(mac);
        const guest = guestOf('dev');
        const full = signedInMac();
        for (let port = 40_000; port <= 40_999; port += 1) {
            full.served.set(port, { funnel: false, plain: false, target: 'http://127.0.0.1:1' });
        }

        // When - twenty ports of the guest are shared, then a twenty-first, then one through the full Mac
        for (let port = 3001; port <= 3020; port += 1) {
            await share(p, guest, String(port), audience.private);
        }
        const most = await failure(share(p, guest, '3021', audience.private));
        const ended = await failure(
            share(await openedOn(full), guestOf('other'), '9000', audience.private),
        );

        // Then - the twenty-first is refused, as is a share on a Mac with no reserved port free
        expect(most).toBe(
            'ports.taken: dev: 3021, 20 ports shared through This Mac, the most a guest may',
        );
        expect(ended).toBe(
            'ports.taken: other: 9000, every port 40000-40999 of This Mac is served',
        );
        expect(servedBy(mac)).toHaveLength(20);
    });

    test('testAPublicShareOfAGuestIsFunneledByItsMac', async () => {
        // Given - a guest with no Tailscale of its own, on a Mac signed in
        const mac = signedInMac();
        const p = await openedOn(mac);
        const guest = guestOf('dev');

        // When - its port 9000 is shared with the internet
        const answered = shared(await share(p, guest, '9000', audience.public));

        // Then - the Mac funnels its first free port of the internet to the guest's address
        expect(answered).toStrictEqual(['9000 public https://mac.tail0.ts.net/']);
        expect(servedBy(mac)).toStrictEqual([`443 ${target} funnel`]);
    });

    test('testAGuestWithItsOwnTailscaleSharesOnIt', async () => {
        // Given - a guest signed in to a tailnet of its own, on a Mac signed in
        const mac = signedInMac();
        const p = await openedOn(mac);
        const guest = guestOf('dev', { exit: 0, output: '100.64.0.9  dev  admin@  linux  -\n' })
            .answer('{}', 0, 'tailscale', 'serve', 'status', '--json')
            .answer(
                'https://dev.tail0.ts.net:9000/\n',
                0,
                'tailscale',
                'serve',
                '--bg',
                '--https',
                '9000',
                'http://127.0.0.1:9000',
            );

        // When - its port 9000 is shared with the private network
        const answered = shared(await share(p, guest, '9000', audience.private));

        // Then - its own Tailscale serves it, and the Mac is asked nothing
        expect(answered).toStrictEqual(['9000 private https://dev.tail0.ts.net:9000/']);
        expect(mac.ran).toStrictEqual([]);
    });

    test('testAMacSignedOutRefusesTheShareOfItsGuest', async () => {
        // Given - a guest with no Tailscale of its own, on a Mac signed out, and a guest of an engine no Mac opened
        const mac = signedInMac();
        mac.signOut();
        const p = await openedOn(mac);

        // When - a port of each is shared with the private network
        const out = await failure(share(p, guestOf('dev'), '9000', audience.private));
        const alone = await failure(
            share(new Ports(unbounded), guestOf('dev'), '9000', audience.private),
        );

        // Then - the first is refused in the Mac's name, the second in the guest's, and nothing is served
        expect([out, alone]).toStrictEqual([
            'ports.signed-out: This Mac',
            'ports.no-tailscale: dev',
        ]);
        expect(servedBy(mac)).toStrictEqual([]);
    });
});
