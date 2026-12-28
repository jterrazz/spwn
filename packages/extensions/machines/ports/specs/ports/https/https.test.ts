import { background } from '@spwn/core/engine/extensiontest';

import {
    failure,
    share,
    shared,
    signedIn,
    tailnet,
    unbounded,
} from '../../../__tests__/ports/machines.ts';
import { audience } from '../../../contract/ports.ts';
import { Ports } from '../../../internal/application/ports.ts';

describe('https', () => {
    test('testHTTPSOffServesThePrivateSharesPlainAndOnServesThemBack', async () => {
        // Given - a Mac that shares 3000 to the tailnet and 4000 to the internet
        const p = new Ports(unbounded);
        const box = signedIn();
        await share(p, box.handle, '3000', audience.private);
        await share(p, box.handle, '4000', audience.public);

        // When - its links go plain, a share is made then, plain is asked again, then https is asked back
        const off = await p.https(background(), box.handle, { state: 'off' });
        const servedOff = await tailnet(box.machine);
        const madeOff = shared(await share(p, box.handle, '5000', audience.private));
        const ran = box.machine.ran.length;
        await p.https(background(), box.handle, { state: 'off' });
        const ranAgain = box.machine.ran.slice(ran);
        await p.unshare(background(), box.handle, { port: '5000' });
        const on = await p.https(background(), box.handle, { state: 'on' });
        const servedOn = await tailnet(box.machine);
        const maybe = await failure(p.https(background(), box.handle, { state: 'maybe' }));

        // Then - the private shares are served plain then over https again, the public one stays https throughout
        expect([off.https, shared(off), servedOff]).toStrictEqual([
            false,
            ['3000 private http://box.tail0.ts.net:3000/', '4000 public https://box.tail0.ts.net/'],
            ['3000 http://127.0.0.1:3000 http', '443 http://127.0.0.1:4000 funnel'],
        ]);
        expect([
            madeOff.includes('5000 private http://box.tail0.ts.net:5000/'),
            ranAgain,
        ]).toStrictEqual([true, []]);
        expect([on.https, shared(on), servedOn]).toStrictEqual([
            true,
            [
                '3000 private https://box.tail0.ts.net:3000/',
                '4000 public https://box.tail0.ts.net/',
            ],
            ['3000 http://127.0.0.1:3000', '443 http://127.0.0.1:4000 funnel'],
        ]);
        expect(maybe).toBe('ports.unknown-scheme: maybe');
    });

    test('testHTTPSOffKeepsAShareWhoseEntryCannotBeTakenBack', async () => {
        // Given - a Mac that shares 3000 to the tailnet, whose take-back fails
        const p = new Ports(unbounded);
        const box = signedIn();
        await share(p, box.handle, '3000', audience.private);
        box.down.add('tailscale serve --https 3000 off');

        // When - its links are made plain
        const refused = await failure(p.https(background(), box.handle, { state: 'off' }));
        const served = await tailnet(box.machine);
        const listed = shared(await p.list(background(), box.handle, { all: '' }));

        // Then - the share keeps its scheme, and the switch says so
        expect(refused).toBe('ports.still-shared: box: 3000, still reached by private');
        expect(served).toStrictEqual(['3000 http://127.0.0.1:3000']);
        expect(listed).toStrictEqual(['3000 private https://box.tail0.ts.net:3000/']);
    });
});
