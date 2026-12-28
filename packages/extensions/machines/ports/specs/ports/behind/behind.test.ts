import { background } from '@spwn/core/engine/extensiontest';

import {
    address,
    guestOf,
    neighbour,
    servedBy,
    signedInMac,
} from '../../../__tests__/ports/mac.ts';
import type { Mac } from '../../../__tests__/ports/mac.ts';
import { failure, listed, share, shared, unbounded } from '../../../__tests__/ports/machines.ts';
import { audience } from '../../../contract/ports.ts';
import { Ports } from '../../../internal/application/ports.ts';

const target = `http://${address}:9000`;

// value: a memory that refuses to write anything.
async function refusing(): Promise<void> {
    throw new Error('the memory is full');
}

describe('behind', () => {
    test('testUnsharingAGuestTakesItsEntryBackFromItsMac', async () => {
        // Given - a guest's port shared through its Mac
        const mac = signedInMac();
        const p = new Ports(unbounded);
        const guest = guestOf(mac, 'dev');
        await share(p, guest, '9000', audience.private);

        // When - it is unshared
        const answered = await p.unshare(background(), guest, { port: '9000' });

        // Then - the Mac serves nothing and the guest shares nothing
        expect([shared(answered), servedBy(mac)]).toStrictEqual([[], []]);
    });

    test('testABeatForgetsAGuestShareItsMacNoLongerServes', async () => {
        // Given - two ports of a guest shared through its Mac, one of them taken back outside Spwn
        const mac = signedInMac();
        const p = new Ports(unbounded);
        const guest = guestOf(mac, 'dev');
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
        const p = new Ports(unbounded);
        const guest = guestOf(mac, 'dev');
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

        // When - its ports are listed
        const answered = await p.list(background(), listening(signedInMac(), 'dev'), { all: '' });

        // Then - what listens on every interface reaches its Mac and the private network alone, so it needs no one
        expect(listed(answered)).toStrictEqual(['8080 private *', '9100 private *']);
    });

    test('testAGuestBridgedOntoTheNetworkAroundItsMacIsReachedByIt', async () => {
        // Given - guests on every interface: bridged around their Mac, one whose Mac is out of reach, and one no Mac runs
        const mac = signedInMac();
        mac.guests.set('dev', '192.168.1.20');
        const p = new Ports(unbounded);

        // When - their ports are listed
        const bridged = await p.list(background(), listening(mac, 'dev'), { all: '' });
        const far = Object.assign(listening(mac, 'dev'), {
            mac: async () => await Promise.reject(new Error('no Mac')),
        });
        const alone = await p.list(background(), far, { all: '' });
        const unsaid = await p.list(background(), listening(mac, 'gone'), { all: '' });

        // Then - what each listens on every interface is reached by the network around, so it needs the owner
        const around = ['8080 needs-you *', '9100 needs-you *'];
        expect([listed(bridged), listed(alone), listed(unsaid)]).toStrictEqual([
            around,
            around,
            around,
        ]);
    });

    test('testABeatTakesBackAGuestShareOnceItsMacRunsItElsewhere', async () => {
        // Given - two guests' ports shared through their Mac
        const mac = signedInMac();
        const p = new Ports(unbounded);
        const guest = guestOf(mac, 'dev');
        const other = guestOf(mac, 'other');
        await share(p, guest, '9000', audience.private);
        await share(p, other, '3000', audience.private);

        // When - the Mac's hypervisor runs the first at another address, and both guests beat
        mac.guests.set('dev', '192.168.64.7');
        await p.tick(background(), guest, new Date(0));
        await p.tick(background(), other, new Date(0));

        // Then - the first share is taken back from the Mac and forgotten, the other kept
        const left = await p.list(background(), guest, { all: '' });
        expect(shared(left)).toStrictEqual([]);
        expect(servedBy(mac)).toStrictEqual([`40001 http://${neighbour}:3000`]);
    });

    test('testTheMacsBeatTakesBackTheSharesOfAGuestThatIsGone', async () => {
        // Given - two guests' ports shared through their Mac, then the first guest deleted
        const mac = signedInMac();
        const p = new Ports(unbounded);
        await share(p, guestOf(mac, 'dev'), '9000', audience.private);
        await share(p, guestOf(mac, 'dev'), '3000', audience.public);
        await share(p, guestOf(mac, 'other'), '3000', audience.private);
        mac.guests.delete('dev');

        // When - the Mac beats, twice
        await p.tick(background(), mac.handle, new Date(0));
        await p.tick(background(), mac.handle, new Date(0));

        // Then - nothing of the deleted guest is served, and what the other shares is
        expect(servedBy(mac)).toStrictEqual([`40001 http://${neighbour}:3000`]);
    });

    test('testHttpsOffServesAGuestShareWhereItsMacRunsItNow', async () => {
        // Given - two guests' ports shared through their Mac, then the first run at another address, the second bridged
        const mac = signedInMac();
        const p = new Ports(unbounded);
        const guest = guestOf(mac, 'dev');
        const other = guestOf(mac, 'other');
        await share(p, guest, '9000', audience.private);
        await share(p, other, '3000', audience.private);
        mac.guests.set('dev', '192.168.64.7');
        mac.guests.set('other', '192.168.1.20');

        // When - both guests' shares are switched to plain http
        await p.https(background(), guest, { state: 'off' });
        const refused = await failure(p.https(background(), other, { state: 'off' }));

        // Then - the first is served again where the Mac runs it now; the second is refused and left as it was served
        expect(refused).toMatch(/^ports\.unreadable: other: 192\.168\.1\.20/u);
        expect(servedBy(mac)).toStrictEqual([
            '40000 http://192.168.64.7:9000 http',
            `40001 http://${neighbour}:3000`,
        ]);
    });

    test('testAGuestIsServedByTheMacItsOwnHandleReachesAndByNoOther', async () => {
        // Given - one Ports asked for a guest of each of two Macs, nothing told as the engine opened
        const [mac, other] = [signedInMac(), signedInMac()];
        const p = new Ports(unbounded);

        // When - a port of each guest is shared
        await share(p, guestOf(mac, 'dev'), '9000', audience.private);
        await share(p, guestOf(other, 'dev'), '9000', audience.private);

        // Then - each Mac serves the port of its own guest
        expect(servedBy(mac)).toStrictEqual([`40000 ${target}`]);
        expect(servedBy(other)).toStrictEqual([`40000 ${target}`]);
    });

    test('testAGuestShareIsCarriedByItsMacBeforeItIsServed', async () => {
        // Given - a Mac whose memory refuses to write anything
        const mac = signedInMac();
        const p = new Ports(unbounded);
        Object.assign(mac.handle, { remember: refusing });

        // When - a guest's port is shared through it
        const refused = await failure(share(p, guestOf(mac, 'dev'), '9000', audience.private));

        // Then - refused, and nothing served that no beat would take back
        expect([refused === '', servedBy(mac)]).toStrictEqual([false, []]);
    });

    test('testTheMacsBeatKeepsWhatItCannotReadOrTakeBack', async () => {
        // Given - a guest's port shared through its Mac, the guest then deleted, and the Mac signed out
        const mac = signedInMac();
        const p = new Ports(unbounded);
        await share(p, guestOf(mac, 'dev'), '9000', audience.private);
        mac.guests.delete('dev');
        mac.signOut();

        // When - the Mac beats
        const beat = await failure(p.tick(background(), mac.handle, new Date(0)));

        // Then - the entry is still what the Mac serves, and still carried for its next beat
        const [kept = ''] = await mac.handle.history(background(), 'ports');
        expect(beat).toMatch(/^ports\.unreadable: This Mac: /u);
        expect(servedBy(mac)).toStrictEqual([`40000 ${target}`]);
        expect(kept).toContain(`"carried":[{"guest":"dev","entry":`);
    });
});

// value: a guest that listens on every interface, IPv4 and IPv6, and on its loopback.
function listening(mac: Mac, name: string): ReturnType<typeof guestOf> {
    return guestOf(mac, name).answer(
        [
            'LISTEN 0 4096 0.0.0.0:8080 0.0.0.0:*',
            'LISTEN 0 4096 [::]:9100 [::]:*',
            'LISTEN 0 4096 127.0.0.1:5432 0.0.0.0:*',
        ].join('\n'),
        0,
        'ss',
        '-Hltn',
    );
}
