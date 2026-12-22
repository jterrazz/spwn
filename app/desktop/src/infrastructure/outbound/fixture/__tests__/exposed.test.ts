import { describe, expect, test } from 'vitest';

import { pinnedToUtc } from '../../../../application/fleet/__tests__/zone.ts';
import { isUnserved } from '../../../../application/fleet/read.ts';
import { fixtureFleet } from '../fleet.ts';
import { clock, value } from './bench.ts';

// value: a read the fixture serves, which a proof requires.
function served<T>(read: T | { readonly unserved: string }): T {
    if (isUnserved(read)) {
        throw new Error('the fixture serves it');
    }
    return read;
}

describe('exposed', () => {
    pinnedToUtc();

    test("a machine's disk holds the demo's four parts, scaled to its size; a device's its machines, its images and the rest", () => {
        // Given - the fixture on the demo's hour
        const fleet = fixtureFleet({ timer: clock() });

        // When - development-linux's storage and the Mac mini's are read
        const machine = served(value(fleet.storage('development-linux')));
        const device = served(value(fleet.storage('mac-mini')));

        // Then - p-machine.js `mStorage`, value for value
        expect(machine).toStrictEqual({
            free: 49,
            parts: [
                { name: 'Its system', size: 14 },
                { name: 'Programs', size: 22 },
                { name: 'Its data', size: 28 },
                { name: 'Caches', size: 7 },
            ],
            total: 120,
        });
        expect([device.parts, device.rest, device.total, device.free]).toStrictEqual([
            [
                { name: 'Machine disks', size: 412 },
                { name: 'System images', size: 96 },
                { name: 'Caches', size: 58 },
                { name: 'Kept by Spwn', size: 6 },
            ],
            { name: 'macOS and the rest', size: 288 },
            1000,
            140,
        ]);
    });

    test("what listens is the demo's table, by the place: a device, the web server, any other machine", () => {
        // Given - the fixture
        const fleet = fixtureFleet({ timer: clock() });

        // When - the network of three places is read
        const rows = ['mac-mini', 'web-server', 'development-linux'].map((place) => {
            const network = served(value(fleet.network(place)));
            return [
                network.signIn,
                ...network.ports.map((one) =>
                    [one.port, one.program, one.reach, one.what].map(String).join(' | '),
                ),
            ];
        });

        // Then - p-machine.js `mNetwork`
        expect(rows).toStrictEqual([
            [
                'Key only · its key is pinned',
                '22 | sshd | the tailnet | Remote login',
                '5000 | ControlCenter | this machine only | AirPlay receiver',
                '41641 | tailscaled | the tailnet | Tailscale',
            ],
            [
                'Key only · its key is pinned',
                '22 | sshd | the tailnet | Sign-in',
                '8080 | caddy | the tailnet | The preview site',
            ],
            [
                'Key only · its key is pinned',
                '22 | sshd | its host only | Sign-in',
                '5173 | node | the tailnet | Dev server',
            ],
        ]);
    });

    test('development-linux is signed out of GitHub until it signs in; every other place is signed in to both', async () => {
        // Given - the fixture
        const timer = clock();
        const fleet = fixtureFleet({ timer });

        // When - its accounts are read, it signs in, and they are read again
        const before = served(value(fleet.accounts('development-linux')));
        const other = served(value(fleet.accounts('web-server')));
        const ran = fleet.run(
            { inputs: { account: 'github', on: 'development-linux' }, name: 'accounts.sign-in' },
            { kind: 'yes' },
        );
        timer.pass(60_000);
        await ran;
        const after = served(value(fleet.accounts('development-linux')));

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
        const machine = served(value(fleet.passwords('development-linux')));
        const bench = served(value(fleet.passwords('tmp-bench4')));

        // Then - p-machine.js `mPasswords`; a secret is a name, a kind and what it is for
        expect(machine).toStrictEqual([
            { kind: 'token', name: 'GitHub token', purpose: 'for Accounts' },
            { kind: 'token', name: 'npm token', purpose: 'for Accounts' },
            { kind: 'key', name: 'Tailscale key', purpose: 'to join the tailnet' },
        ]);
        expect(bench.map((one) => one.name)).toStrictEqual(['Tailscale key']);
    });

    test("the web server's check: 99.98 % up, answers in 12 ms, last asked 20 s ago", () => {
        // Given - the fixture
        const fleet = fixtureFleet({ timer: clock() });

        // When - the serving of the web server and of a machine that serves nothing are read
        const web = served(value(fleet.servers('web-server')));
        const none = served(value(fleet.servers('development-linux')));

        // Then - p-machine.js `mServers`
        expect(web).toStrictEqual({
            answersIn: 12,
            checked: Date.parse('2026-12-13T09:59:40Z'),
            health: 'its check answers',
            keeps: { says: 'Spwn starts it again when it stops by itself.', tone: 'ok' },
            server: true,
            uptime: 99.98,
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
            {
                inputs: { bare: 'yes', for: 'mac-mini', name: 'awake', value: 'off' },
                name: 'settings.set',
            },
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
            value(fleet.storage('development-linux')),
            value(fleet.network('development-linux')),
            value(fleet.accounts('development-linux')),
            value(fleet.passwords('development-linux')),
            value(fleet.servers('web-server')),
            value(fleet.awake('mac-mini')),
        ];

        // Then - each unserved
        expect(reads.map((one) => isUnserved(one))).toStrictEqual(reads.map(() => true));
    });
});
