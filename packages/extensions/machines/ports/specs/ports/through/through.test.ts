import { background } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';

import {
    address,
    guestOf,
    neighbour,
    servedBy,
    signedInMac,
} from '../../../__tests__/ports/mac.ts';
import type { Mac } from '../../../__tests__/ports/mac.ts';
import { failure, share, unbounded } from '../../../__tests__/ports/machines.ts';
import { audience } from '../../../contract/ports.ts';
import { declared } from '../../../internal/application/declaration.ts';
import { Ports } from '../../../internal/application/ports.ts';
import { ports as drawn } from '../../../internal/infrastructure/page/ports.ts';

const target = `http://${address}:9000`;

// value: what a guest's Tailscale answers when the guest clearly has none of its own to share by: signed out, by its
// own words, alone or with the link to sign in at.
const none = [
    { exit: 1, output: 'Logged out.\n' },
    { exit: 1, output: 'Logged out.\nLog in at: https://login.tailscale.com/a/1\n' },
];

// value: what a guest's Tailscale answers when it is there and says neither, and the words a refusal gives of it.
const unclear = [
    [{ exit: 1, output: 'Tailscale is stopped.\n' }, 'Tailscale is stopped.'],
    [
        { exit: 1, output: 'Machine is not yet approved by tailnet admin.\n' },
        'Machine is not yet approved by tailnet admin.',
    ],
    [
        { errors: 'failed to connect to local tailscaled\n', exit: 1, output: '' },
        'failed to connect to local tailscaled',
    ],
    [{ exit: 1, output: 'not Logged out. at all\n' }, 'not Logged out. at all'],
    [{ exit: 64, output: '' }, 'exit 64'],
] as const;

// value: one guest of the extension as the program holds it, on that Mac.
function commanded(mac: Mac, own?: { exit: number; output: string }): Machine {
    return guestOf(mac, 'dev', own, declared({ bound: unbounded, drawn }));
}

describe('through', () => {
    test('a share its Mac serves names the Mac in the answer, the list and the page, and one of its own names none', async () => {
        // Given - a guest with no Tailscale of its own on a Mac signed in, sharing one port beyond itself
        const mac = signedInMac();
        const p = new Ports(unbounded);
        const guest = guestOf(mac, 'dev');

        // When - a port is shared through the Mac, another with the guest alone, then both are listed
        const answered = await share(p, guest, '9000', audience.private);
        await share(p, guest, '3000', audience.local);
        const listed = await p.list(background(), guest, { all: '' });
        const page = JSON.stringify(drawn(JSON.stringify(listed)));

        // Then - the Mac is named on the share it serves, and on no other
        expect(answered.shares.map((one) => one.through)).toStrictEqual(['This Mac']);
        expect(listed.shares.map((one) => [one.port, one.through])).toStrictEqual([
            [3000, undefined],
            [9000, 'This Mac'],
        ]);
        expect(page).toContain('"https://mac.tail0.ts.net:40000/ · through This Mac"');
        expect(page).toContain('"http://localhost:3000"');
    });

    test('an entry the Mac did not take back names the Mac in the refusal, the list and the page', async () => {
        // Given - a guest's port shared through its Mac, which then signs out
        const mac = signedInMac();
        const p = new Ports(unbounded);
        const guest = guestOf(mac, 'dev');
        await share(p, guest, '9000', audience.private);
        mac.signOut();

        // When - it is unshared, then listed
        const refused = await failure(p.unshare(background(), guest, { port: '9000' }));
        const listed = await p.list(background(), guest, { all: '' });
        const page = JSON.stringify(drawn(JSON.stringify(listed)));

        // Then - each says the Mac still serves it
        expect(refused).toBe(
            'ports.still-shared: dev: 9000, still reached by private through This Mac',
        );
        expect(listed.owed.map((one) => one.through)).toStrictEqual(['This Mac']);
        expect(page).toContain('"taken back at the next beat, on 40000 · through This Mac"');
    });

    test.each(none)('a guest signed out by its own words is shared by its Mac: %j', async (own) => {
        // Given - a guest whose Tailscale says it is logged out, on a Mac signed in
        const mac = signedInMac();
        const p = new Ports(unbounded);

        // When - its port is shared
        const answered = await share(p, guestOf(mac, 'dev', own), '9000', audience.private);

        // Then - the Mac serves it, and the answer says so
        expect(answered.shares.map((one) => one.through)).toStrictEqual(['This Mac']);
        expect(servedBy(mac)).toStrictEqual([`40000 ${target}`]);
    });

    test.each(unclear)(
        'a guest whose Tailscale is there and unclear is refused, its Mac asked nothing: %j',
        async (own, said) => {
            // Given - a guest whose Tailscale is neither signed in nor signed out, on a Mac signed in
            const mac = signedInMac();
            const p = new Ports(unbounded);

            // When - its port is shared to its tailnet, then to the internet
            const tailnet = await failure(
                share(p, guestOf(mac, 'dev', own), '9000', audience.private),
            );
            const internet = await failure(
                share(p, guestOf(mac, 'dev', own), '9000', audience.public),
            );

            // Then - each is refused in the guest's name and its Tailscale's words, and the Mac ran nothing
            const refused = `ports.tailscale-unclear: dev: ${said}`;
            expect([tailnet, internet]).toStrictEqual([refused, refused]);
            expect(mac.ran).toStrictEqual([]);
        },
    );

    test('a guest whose Tailscale could not be asked is refused, its Mac asked nothing', async () => {
        // Given - a guest that answers no command, on a Mac signed in
        const mac = signedInMac();
        const p = new Ports(unbounded);

        // When - its port is shared
        const refused = await failure(
            share(p, guestOf(mac, 'dev').unplug(), '9000', audience.private),
        );

        // Then - it is refused in the guest's name, and the Mac ran nothing
        expect(refused).toBe('ports.unreadable: dev: the machine does not answer');
        expect(mac.ran).toStrictEqual([]);
    });

    test('a public share through the Mac says so before its word is asked, and changes nothing', async () => {
        // Given - a guest with no Tailscale of its own, and one signed in to its own
        const mac = signedInMac();
        const guest = commanded(mac);
        const own = commanded(mac, {
            exit: 0,
            output: '100.64.0.9  dev  admin@  linux  -\n',
        });
        const words = ['ports', 'share', '9000', '--on', 'dev', '--to', 'public'];

        // When - each is shared to the internet with no word given
        const [exit, answered, asked] = await guest.command(...words);
        const ownAnswered = await own.command(...words);
        const before = [...mac.ran];

        // Then - the first names the Mac beside what opens, the second names none, and the Mac ran nothing
        const opens =
            'public: port 9000 of the machine, reached by anyone on the internet once shared';
        expect([exit, answered]).toStrictEqual([2, '']);
        expect(asked).toBe(
            `confirmation.word-needed: ${opens}, through This Mac, as dev has no Tailscale signed in`,
        );
        expect(ownAnswered[2]).toBe(`confirmation.word-needed: ${opens}`);
        expect(before).toStrictEqual([]);
    });

    test('a public share given its word is served by the Mac it named', async () => {
        // Given - a guest with no Tailscale of its own on a Mac signed in
        const mac = signedInMac();
        const guest = commanded(mac);

        // When - it is shared to the internet with its word
        const [exit, answered] = await guest.command(
            'ports',
            'share',
            '9000',
            '--on',
            'dev',
            '--to',
            'public',
            '--confirm',
            'public',
        );

        // Then - the Mac funnels it, and the answer names the Mac
        expect([exit, answered.includes('"through":"This Mac"')]).toStrictEqual([0, true]);
        expect(servedBy(mac)).toStrictEqual([`443 ${target} funnel`]);
    });

    test('a public share of a guest whose Tailscale is unclear is refused before its word is asked', async () => {
        // Given - a guest whose Tailscale is stopped, on a Mac signed in
        const mac = signedInMac();
        const guest = commanded(mac, { exit: 1, output: 'Tailscale is stopped.\n' });

        // When - it is shared to the internet with no word given
        const [exit, , refused] = await guest.command(
            'ports',
            'share',
            '9000',
            '--on',
            'dev',
            '--to',
            'public',
        );

        // Then - it is refused, and no word is asked for what would not run
        expect([exit, refused]).toStrictEqual([
            2,
            'ports.tailscale-unclear: dev: Tailscale is stopped.',
        ]);
        expect(mac.ran).toStrictEqual([]);
    });

    test('a refusal of the Mac names the Mac and the guest it would share for', async () => {
        // Given - a Mac signed out, one with no Tailscale, and one whose three ports of the internet are served
        const out = signedInMac();
        out.signOut();
        const bare = signedInMac();
        bare.uninstall();
        const full = signedInMac();
        for (const port of [443, 8443, 10_000]) {
            full.served.set(port, { funnel: true, plain: false, target: 'http://127.0.0.1:1' });
        }

        // When - a guest of each is shared to the internet
        const refusals: string[] = [];
        for (const mac of [out, bare, full]) {
            const p = new Ports(unbounded);
            const guest = guestOf(mac, 'dev');
            refusals.push(await failure(share(p, guest, '9000', audience.public)));
        }

        // Then - each names the Mac first, then the guest and its port
        const mac = 'This Mac, which would share 9000 of dev';
        expect(refusals).toStrictEqual([
            `ports.signed-out: ${mac}`,
            `ports.no-tailscale: ${mac}`,
            `ports.no-funnel-port: ${mac}`,
        ]);
    });

    test('unsharing takes back exactly the entry the Mac serves, the guest stopped or changed since', async () => {
        // Given - two guests shared through their Mac beside an entry of its own, then the first guest answers nothing
        const mac = signedInMac();
        mac.served.set(40_000, { funnel: false, plain: false, target: 'http://127.0.0.1:8000' });
        const p = new Ports(unbounded);
        const guest = guestOf(mac, 'dev');
        await share(p, guest, '9000', audience.private);
        await share(p, guestOf(mac, 'other'), '9000', audience.private);
        mac.guests.delete('dev');

        // When - the first is unshared
        const answered = await p.unshare(background(), guest.unplug(), { port: '9000' });

        // Then - its entry alone is gone, though the guest answers nothing
        expect(answered.shares).toStrictEqual([]);
        expect(servedBy(mac)).toStrictEqual([
            '40000 http://127.0.0.1:8000',
            `40002 http://${neighbour}:9000`,
        ]);
    });
});
