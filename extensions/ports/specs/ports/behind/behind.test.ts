import { background } from '@spwn/core/engine/extensiontest';

import { audience } from '../../../contract/ports.ts';
import { Ports } from '../../../internal/application/ports.ts';
import { address, guestOf, openedOn, servedBy, signedInMac } from '../__setup__/mac.ts';
import { listed, share, shared, unbounded } from '../__setup__/machines.ts';

const target = `http://${address}:9000`;

describe('behind', () => {
    test('testUnsharingAGuestTakesItsEntryBackFromItsMac', async () => {
        // Given - a guest's port shared through its Mac
        const mac = signedInMac();
        const p = await openedOn(mac);
        const guest = guestOf('dev');
        await share(p, guest, '9000', audience.private);

        // When - it is unshared
        const answered = await p.unshare(background(), guest, { port: '9000' });

        // Then - the Mac serves nothing and the guest shares nothing
        expect([shared(answered), servedBy(mac)]).toStrictEqual([[], []]);
    });

    test('testABeatForgetsAGuestShareItsMacNoLongerServes', async () => {
        // Given - two ports of a guest shared through its Mac, one of them taken back outside Spwn
        const mac = signedInMac();
        const p = await openedOn(mac);
        const guest = guestOf('dev');
        await share(p, guest, '9000', audience.private);
        await share(p, guest, '3000', audience.private);
        mac.served.delete(40_000);

        // When - the guest beats
        await p.tick(background(), guest, new Date(0));
        const answered = await p.list(background(), guest, { all: '' });

        // Then - the share the Mac still serves is kept, the other forgotten
        expect(shared(answered)).toStrictEqual(['3000 private https://mac.tail0.ts.net:40001/']);
    });

    test('testHttpsOffServesAGuestShareOverPlainHttpOnItsMac', async () => {
        // Given - a guest's port shared through its Mac over https
        const mac = signedInMac();
        const p = await openedOn(mac);
        const guest = guestOf('dev');
        await share(p, guest, '9000', audience.private);

        // When - the guest's shares are switched to plain http
        const answered = await p.https(background(), guest, { state: 'off' });

        // Then - the Mac serves it again over plain http, on the same port
        expect(shared(answered)).toStrictEqual(['9000 private http://mac.tail0.ts.net:40000/']);
        expect(servedBy(mac)).toStrictEqual([`40000 ${target} http`]);
    });

    test('testWhoReachesAPortDependsOnItsAddressAndWhereItsMachineSits', async () => {
        // Given - a guest behind its Mac's network that listens on every interface, and on its loopback
        const p = new Ports(unbounded);
        const guest = guestOf('dev').answer(
            [
                'LISTEN 0 4096 0.0.0.0:8080 0.0.0.0:*',
                'LISTEN 0 4096 [::]:9100 [::]:*',
                'LISTEN 0 4096 127.0.0.1:5432 0.0.0.0:*',
            ].join('\n'),
            0,
            'ss',
            '-Hltn',
        );

        // When - its ports are listed
        const answered = await p.list(background(), guest, { all: '' });

        // Then - what listens on every interface reaches its Mac and the private network alone, so it needs no one
        expect(listed(answered)).toStrictEqual(['8080 private *', '9100 private *']);
    });
});
