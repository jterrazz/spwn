import { background } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/extension';

import { address, guestOf, servedBy, signedInMac } from '../../../__tests__/ports/mac.ts';
import type { Mac } from '../../../__tests__/ports/mac.ts';
import {
    failure,
    share,
    shared,
    signedIn,
    signedOut,
    tailnet,
    unbounded,
} from '../../../__tests__/ports/machines.ts';
import type { Flaky } from '../../../__tests__/ports/machines.ts';
import { audience } from '../../../contract/ports.ts';
import { Ports } from '../../../internal/application/ports.ts';

const context = background();

// value: the commands that only read, which a plan alone may run.
const reads = new Set(['ifconfig', 'tailscale serve status --json', 'tailscale status']);

function changed(ran: readonly string[]): readonly string[] {
    return ran.filter((one) => !reads.has(one) && !one.startsWith('lsof '));
}

// value: what a guest's Mac serves and keeps, and what the guest keeps.
async function kept(mac: Mac, guest: Machine): Promise<readonly unknown[]> {
    const near = await mac.handle.history(context, 'ports');
    const far = await guest.history(context, 'ports');
    return [servedBy(mac), [...near], [...far]];
}

// value: what a share is refused with, foretold then asked.
async function both(
    p: Ports,
    box: Flaky,
    port: string,
    to: string,
): Promise<readonly [string, string]> {
    const plan = await failure(p.plans.share(context, box.handle, { port, to }));
    return [plan, await failure(share(p, box.handle, port, to))];
}

// value: the port of a share of box taken back outside Spwn, and given to another program.
async function given(box: Flaky, port: string): Promise<void> {
    await box.machine.run(context, 'tailscale', 'serve', '--https', port, 'off');
    const other = ['tailscale', 'serve', '--bg', '--https', port, 'http://127.0.0.1:7000'];
    await box.machine.run(context, ...other);
}

describe('plans', () => {
    test('a share foretold says who would reach the port and by which link, and opens nothing', async () => {
        // Given - a Mac signed in to a tailnet that serves nothing
        const p = new Ports(unbounded);
        const box = signedIn();

        // When - a private share is foretold, then a public one
        const near = await p.plans.share(context, box.handle, { port: '3000', to: '' });
        const far = await p.plans.share(context, box.handle, { port: '3000', to: audience.public });
        const list = await p.list(context, box.handle, { all: '' });
        const open = await tailnet(box.machine);

        // Then - each names its audience and its port, and nothing is served or kept
        expect(near).toStrictEqual({
            steps: [
                'Open port 3000 of box to every machine of the private network of box, by a link over https on port 3000 of box',
            ],
            writes: ['ports.ports/box', 'tailscale.serve/box/3000'],
        });
        expect(far).toStrictEqual({
            steps: [
                'Open port 3000 of box to anyone on the internet, by a link over https on port 443 of box',
            ],
            writes: ['ports.ports/box', 'tailscale.funnel/box/443'],
        });
        expect([open, shared(list)]).toStrictEqual([[], []]);
    });

    test('a public share answers its plan before its word is asked, and asks it still to run', async () => {
        // Given - a Mac signed in, and the call as a person asks it
        const box = signedIn();
        const words = ['ports', 'share', '--on', 'box', '3000', '--to', 'public'];

        // When - its plan is asked with no word, then the share itself
        const [exit, plan] = await box.machine.command(...words, '--plan');
        const asked = await box.machine.command(...words);
        const open = await tailnet(box.machine);

        // Then - the plan says what it opens, and the share waits for its word
        expect(exit).toBe(0);
        expect(plan).toContain('to anyone on the internet');
        expect(asked[2]).toContain('confirmation.word-needed: public');
        expect(open).toStrictEqual([]);
    });

    test('a share that changes its audience names the link it closes, and is what the share then does', async () => {
        // Given - a Mac that shares 3000 to its tailnet
        const p = new Ports(unbounded);
        const box = signedIn();
        await share(p, box.handle, '3000', audience.private);

        // When - the same share, a public one and none beyond the Mac are foretold, then the public one is made
        const same = await p.plans.share(context, box.handle, {
            port: '3000',
            to: audience.private,
        });
        const far = await p.plans.share(context, box.handle, { port: '3000', to: audience.public });
        const alone = await p.plans.share(context, box.handle, {
            port: '3000',
            to: audience.local,
        });
        await share(p, box.handle, '3000', audience.public);
        const stands = await tailnet(box.machine);

        // Then - the first changes nothing, the others close the link first, and the share is where it was foretold
        const closes =
            'Close https://box.tail0.ts.net:3000/, by which every machine of the private network of box reached port 3000 of box';
        expect(same).toStrictEqual({
            steps: ['Leave port 3000 of box shared as it is, at https://box.tail0.ts.net:3000/'],
            writes: [],
        });
        expect(far.steps).toStrictEqual([
            closes,
            'Open port 3000 of box to anyone on the internet, by a link over https on port 443 of box',
        ]);
        expect(alone).toStrictEqual({
            steps: [closes, 'Keep port 3000 to box alone: Spwn opens no link to it'],
            writes: ['ports.ports/box', 'tailscale.serve/box/3000'],
        });
        expect(stands).toStrictEqual(['443 http://127.0.0.1:3000 funnel']);
    });

    test('a share of a guest names the Mac that would serve it, and leaves the Mac as it was', async () => {
        // Given - a guest with no Tailscale of its own, on a Mac where a program listens on 40000
        const mac = signedInMac();
        mac.listening.add(40_000);
        const p = new Ports(unbounded);
        const guest = guestOf(mac, 'dev');
        const before = await kept(mac, guest);

        // When - its port is foretold to the private network
        const plan = await p.plans.share(context, guest, { port: '9000', to: audience.private });
        const after = await kept(mac, guest);
        const asked = changed(mac.ran);
        await share(p, guest, '9000', audience.private);

        // Then - the Mac and the port it would give are named, nothing is changed, and the share takes that port
        expect(plan).toStrictEqual({
            steps: [
                'Open port 9000 of dev to every machine of the private network of This Mac, by a link over https on port 40001 of This Mac, as dev has no Tailscale signed in',
            ],
            writes: ['ports.ports/dev', 'ports.ports/This Mac', 'tailscale.serve/This Mac/40001'],
        });
        expect([after, asked]).toStrictEqual([before, []]);
        expect(servedBy(mac)).toStrictEqual([`40001 http://${address}:9000`]);
    });

    test('a share is refused by its plan where the share would be', async () => {
        // Given - a Mac whose tailnet serves 3000 and the three ports of the internet, and a machine signed out
        const served = { '443': 1, '3000': 2, '8443': 3, '10000': 4 };
        const box = signedIn(
            Object.fromEntries(
                Object.entries(served).map(([on, port]) => [on, { funnel: on !== '3000', port }]),
            ),
        );
        const out = signedOut();
        const p = new Ports(unbounded);

        // When - each is foretold, then asked
        const refused = [
            await both(p, box, '22', audience.private),
            await both(p, box, '3000', 'nowhere'),
            await both(p, box, '3000', audience.private),
            await both(p, box, '4000', audience.public),
            await both(p, out, '3000', audience.private),
        ];

        // Then - each plan is refused in the words of its share
        expect(refused.map(([plan]) => plan.split(':')[0])).toStrictEqual([
            'ports.reserved',
            'ports.unknown-audience',
            'ports.taken',
            'ports.no-funnel-port',
            'ports.signed-out',
        ]);
        expect(refused.map(([plan]) => plan)).toStrictEqual(refused.map(([, asked]) => asked));
    });

    test('an unshare foretold names the link it closes and who loses it, and closes nothing', async () => {
        // Given - a Mac that shares 3000 to the internet, 4000 with itself alone, and 5000 no more on its tailnet
        const p = new Ports(unbounded);
        const box = signedIn();
        await share(p, box.handle, '3000', audience.public);
        await share(p, box.handle, '4000', audience.local);
        await share(p, box.handle, '5000', audience.private);
        await box.machine.run(context, 'tailscale', 'serve', '--https', '5000', 'off');

        // When - each is foretold, and a port that is not shared
        const steps: (readonly string[])[] = [];
        for (const port of ['3000', '4000', '5000']) {
            const plan = await p.plans.unshare(context, box.handle, { port });
            steps.push(plan.steps);
        }
        const refused = await failure(p.plans.unshare(context, box.handle, { port: '6000' }));
        const stands = await tailnet(box.machine);

        // Then - each says what stands, the last is refused, and the public link is still served
        expect(steps).toStrictEqual([
            [
                'Close https://box.tail0.ts.net/, by which anyone on the internet reached port 3000 of box',
            ],
            ['Forget port 4000 of box, which Spwn opened to nobody else'],
            ['Forget https://box.tail0.ts.net:5000/, which box no longer serves'],
        ]);
        expect(refused).toBe('ports.not-shared: box: 6000');
        expect(stands).toStrictEqual(['443 http://127.0.0.1:3000 funnel']);
    });

    test('a plan whose network cannot be read is refused as its change would be', async () => {
        // Given - a guest shared through its Mac, which then signs out
        const mac = signedInMac();
        const p = new Ports(unbounded);
        const guest = guestOf(mac, 'dev');
        await share(p, guest, '9000', audience.private);
        mac.signOut();

        // When - its unshare is foretold, then asked
        const foretold = await failure(p.plans.unshare(context, guest, { port: '9000' }));
        const asked = await failure(p.unshare(context, guest, { port: '9000' }));

        // Then - both say the port is still reached
        expect(foretold).toBe(
            'ports.still-shared: dev: 9000, still reached by private through This Mac',
        );
        expect(asked).toBe(foretold);
    });

    test('a switch to plain http names each link that stops and the one after it, and no public link', async () => {
        // Given - a Mac that shares 3000 to its tailnet and 4000 to the internet
        const p = new Ports(unbounded);
        const box = signedIn();
        await share(p, box.handle, '3000', audience.private);
        await share(p, box.handle, '4000', audience.public);
        const before = await tailnet(box.machine);

        // When - plain http is foretold, then https, which it has
        const off = await p.plans.https(context, box.handle, { state: 'off' });
        const on = await p.plans.https(context, box.handle, { state: 'on' });
        const maybe = await failure(p.plans.https(context, box.handle, { state: 'maybe' }));
        const stands = await tailnet(box.machine);

        // Then - the private link alone moves, and nothing did
        expect(off).toStrictEqual({
            steps: [
                'Serve the private links of box over plain http, those made later too',
                'Close https://box.tail0.ts.net:3000/, by which every machine of the private network of box reached port 3000 of box',
                'Open port 3000 of box to every machine of the private network of box, by a link over plain http on port 3000 of box',
            ],
            writes: ['ports.ports/box', 'tailscale.serve/box/3000'],
        });
        expect(on).toStrictEqual({
            steps: ['Leave the private links of box over https, as they are'],
            writes: [],
        });
        expect(maybe).toBe('ports.unknown-scheme: maybe');
        expect(stands).toStrictEqual(before);
    });

    test('a switch never takes the port of a share the network gave to something else, and changes no other', async () => {
        // Given - a Mac that shares 3000 and 4000, the port of 4000 given to another program outside Spwn
        const p = new Ports(unbounded);
        const box = signedIn();
        await share(p, box.handle, '3000', audience.private);
        await share(p, box.handle, '4000', audience.private);
        await given(box, '4000');
        const served = await tailnet(box.machine);
        const table = [...(await box.handle.history(context, 'ports'))];

        // When - plain http is foretold, then asked
        const foretold = await failure(p.plans.https(context, box.handle, { state: 'off' }));
        const asked = await failure(p.https(context, box.handle, { state: 'off' }));
        const stands = await tailnet(box.machine);
        const after = [...(await box.handle.history(context, 'ports'))];

        // Then - both are refused, the first link and the scheme are as they were, and so is the other program
        expect([foretold, asked]).toStrictEqual([
            'ports.taken: box: 4000',
            'ports.taken: box: 4000',
        ]);
        expect(stands).toStrictEqual(served);
        expect(stands).toContain('4000 http://127.0.0.1:7000');
        expect(after).toStrictEqual(table);
    });

    test('a port another program takes while the switch moves the others is not taken from it', async () => {
        // Given - a Mac that shares 3000 and 4000, and a program that takes 4000 once 3000 is served again
        const p = new Ports(unbounded);
        const box = signedIn();
        await share(p, box.handle, '3000', audience.private);
        await share(p, box.handle, '4000', audience.private);
        const pending = ['4000'];
        const handle: Machine = {
            ...box.handle,
            run: async (asking, ...command) => {
                const ran = await box.handle.run(asking, ...command);
                const port = command.includes('--bg') ? pending.pop() : undefined;
                if (port !== undefined) {
                    await given(box, port);
                }
                return ran;
            },
        };

        // When - plain http is asked
        const asked = await failure(p.https(context, handle, { state: 'off' }));
        const stands = await tailnet(box.machine);

        // Then - the first link moved, the switch stops at the second, and the other program is served as it was
        expect(asked).toBe('ports.taken: box: 4000, once 3000 had moved');
        expect(stands).toStrictEqual([
            '3000 http://127.0.0.1:3000 http',
            '4000 http://127.0.0.1:7000',
        ]);
    });

    test('a link another program holds since is forgotten, and its entry is not among the writes', async () => {
        // Given - a Mac whose share of 3000 went outside Spwn, its port given to another program
        const p = new Ports(unbounded);
        const box = signedIn();
        await share(p, box.handle, '3000', audience.private);
        await given(box, '3000');

        // When - its removal and a share with the machine alone are foretold, then the removal is made
        const unshared = await p.plans.unshare(context, box.handle, { port: '3000' });
        const local = await p.plans.share(context, box.handle, {
            port: '3000',
            to: audience.local,
        });
        await p.unshare(context, box.handle, { port: '3000' });
        const stands = await tailnet(box.machine);

        // Then - each writes the table alone, and the other program is served as it was
        expect(unshared.seen).toMatch(/^[0-9a-f]{16}$/u);
        expect(unshared.steps).toStrictEqual([
            'Forget https://box.tail0.ts.net:3000/, whose place another program now holds on box',
        ]);
        expect(unshared.writes).toStrictEqual(['ports.ports/box']);
        expect(local.writes).toStrictEqual(['ports.ports/box']);
        expect(stands).toStrictEqual(['3000 http://127.0.0.1:7000']);
    });
});
