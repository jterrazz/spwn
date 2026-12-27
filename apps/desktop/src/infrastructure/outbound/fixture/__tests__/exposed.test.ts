import { describe, expect, test } from 'vitest';

import { pinnedToUtc } from '../../../../application/fleet/__tests__/zone.ts';
import { isUnserved, UNSERVED } from '../../../../application/fleet/read.ts';
import { fixtureFleet } from '../fleet.ts';
import { clock, value } from './bench.ts';

// value: a developer's machine and a bench of the fixture.
const linux = 'domekitchen-linux';
const temporary = 'tmp-bench9';

// value: a read the fixture serves, which a proof requires.
function served<T>(read: T | { readonly unserved: string }): T {
    if (isUnserved(read)) {
        throw new Error('the fixture serves it');
    }
    return read;
}

describe('exposed', () => {
    pinnedToUtc();

    test('a disk holds the caches it can rebuild and everything else, the only shares a disk is ever read in', () => {
        // Given - the fixture on the demo's hour
        const fleet = fixtureFleet({ timer: clock() });

        // When - domekitchen-linux's storage and the Mac mini's are read
        const machine = served(value(fleet.storage('domekitchen-linux')));
        const device = served(value(fleet.storage('mac-mini')));

        // Then - the two shares, which make its total with what is free
        expect(machine).toStrictEqual({
            free: 49,
            parts: [{ name: 'Caches', size: 7 }],
            rest: { name: 'Everything else', size: 64 },
            total: 120,
        });
        expect([device.parts, device.rest, device.total, device.free]).toStrictEqual([
            [{ name: 'Caches', size: 58 }],
            { name: 'Everything else', size: 802 },
            1000,
            140,
        ]);
    });

    test('what listens is said by its port, its program and who reaches it, never by a purpose no read knows', () => {
        // Given - the fixture
        const fleet = fixtureFleet({ timer: clock() });

        // When - the network of three places is read
        const rows = ['mac-mini', 'web-server', 'domekitchen-linux'].map((place) => {
            const network = served(value(fleet.network(place)));
            return [
                isUnserved(network.signIn) && network.ports.every((one) => isUnserved(one.what)),
                ...network.ports.map((one) =>
                    [one.port, one.program, one.reach].map(String).join(' | '),
                ),
            ];
        });

        // Then - the demo's table, with no purpose and no way of signing in
        expect(rows).toStrictEqual([
            [
                true,
                '22 | sshd | the tailnet',
                '5000 | ControlCenter | this machine only',
                '41641 | tailscaled | the tailnet',
            ],
            [true, '22 | sshd | the tailnet', '8080 | caddy | the tailnet'],
            [true, '22 | sshd | its host only', '5173 | node | the tailnet'],
        ]);
    });

    test('domekitchen-linux is signed out of GitHub until it signs in; every other place is signed in to both', async () => {
        // Given - the fixture
        const timer = clock();
        const fleet = fixtureFleet({ timer });

        // When - its accounts are read, it signs in, and they are read again
        const before = served(value(fleet.accounts('domekitchen-linux')));
        const other = served(value(fleet.accounts('web-server')));
        const ran = fleet.run(
            { inputs: { account: 'github', on: 'domekitchen-linux' }, name: 'accounts.sign-in' },
            { kind: 'yes' },
        );
        timer.pass(60_000);
        await ran;
        const after = served(value(fleet.accounts('domekitchen-linux')));

        // Then - p-machine.js `mAccounts`
        expect(before).toStrictEqual([
            { id: 'github', name: 'GitHub', said: 'Signed out since yesterday', signedIn: false },
            { id: 'npm', name: 'npm', said: 'Signed in, from the vault', signedIn: true },
        ]);
        expect(other.map((one) => one.signedIn)).toStrictEqual([true, true]);
        expect(after.map((one) => one.said)).toStrictEqual([
            'Signed in, from the vault',
            'Signed in, from the vault',
        ]);
    });

    test('a machine reads its two tokens and the tailnet key, a bench the key alone, each by its name and never a value', () => {
        // Given - the fixture
        const fleet = fixtureFleet({ timer: clock() });

        // When - the passwords of a developer's machine and of a bench are read
        const machine = served(value(fleet.passwords(linux)));
        const bench = served(value(fleet.passwords(temporary)));

        // Then - p-machine.js `mPasswords`; a secret is a name and a kind, and the vault keeps no purpose
        expect(machine).toStrictEqual([
            { kind: 'token', name: 'GitHub token', purpose: UNSERVED },
            { kind: 'token', name: 'npm token', purpose: UNSERVED },
            { kind: 'key', name: 'Tailscale key', purpose: UNSERVED },
        ]);
        expect(bench.map((one) => one.name)).toStrictEqual(['Tailscale key']);
    });

    test("the web server's check answers, last asked 20 s ago", () => {
        // Given - the fixture
        const fleet = fixtureFleet({ timer: clock() });

        // When - the serving of the web server and of a machine that serves nothing are read
        const web = served(value(fleet.servers('web-server')));
        const none = served(value(fleet.servers('domekitchen-linux')));

        // Then - p-machine.js `mServers`
        expect(web).toStrictEqual({
            checked: Date.parse('2026-12-13T09:59:40Z'),
            health: 'its check answers',
            keeps: { says: 'Spwn starts it again when it stops by itself.', tone: 'ok' },
            server: true,
            tone: 'ok',
        });
        expect(none.server).toBe(false);
    });

    test('the Mac mini is kept awake until 18:00, then may sleep once that is stopped; a device that is away is not read', async () => {
        // Given - the fixture
        const timer = clock();
        const fleet = fixtureFleet({ timer });

        // When - the Mac mini's awake is read, stopped, read again; then the other devices'
        const before = served(value(fleet.awake('mac-mini')));
        const ran = fleet.run(
            { inputs: { device: 'mac-mini' }, name: 'awake.off' },
            { kind: 'yes' },
        );
        timer.pass(60_000);
        await ran;
        const after = served(value(fleet.awake('mac-mini')));

        // Then - p-machine.js `WIDGETS.awake`
        expect(before.kept).toStrictEqual({ at: '18:00', kind: 'until' });
        expect(after.kept).toStrictEqual({ kind: 'may-sleep' });
        const [other, away] = [
            value(fleet.awake('macbook-pro')),
            value(fleet.awake('mac-mini-old')),
        ];
        expect(served(other).kept).toStrictEqual({ kind: 'awake' });
        expect(isUnserved(away)).toBe(true);
    });

    test('the engine-shaped variant serves none of what an extension exposes', () => {
        // Given - the fixture as the engine would answer
        const fleet = fixtureFleet({ timer: clock(), variant: 'unserved' });

        // When - every such read is made
        const reads: unknown[] = [
            value(fleet.storage('domekitchen-linux')),
            value(fleet.network('domekitchen-linux')),
            value(fleet.accounts('domekitchen-linux')),
            value(fleet.passwords(linux)),
            value(fleet.servers('web-server')),
            value(fleet.awake('mac-mini')),
        ];

        // Then - each unserved
        expect(reads.map((one) => isUnserved(one))).toStrictEqual(reads.map(() => true));
    });
});
