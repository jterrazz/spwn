import { describe, expect, test } from 'vitest';

import { commandOf } from '../../../../../../application/fleet/commands.ts';
import {
    aboveOf,
    levelName,
    originOf,
    ownLevel,
    reachOf,
    resolvedAt,
    setCall,
    spotOf,
    spotsOf,
    targetOf,
    treeOf,
    unsetCall,
} from '../levels.ts';
import { demo } from './demo.ts';

const BUILT = (): boolean => true;

describe('levels', () => {
    test('every place of the fleet in the tree order: each device, then its machines', () => {
        // Given - the demo's fleet
        const { devices } = demo();

        // Then - the Mac mini first, its machines under it, the old Mac mini last
        const spots = spotsOf(devices).map((one) => `${one.isDevice ? '' : '  '}${one.id}`);
        expect(spots.slice(0, 3)).toStrictEqual([
            'mac-mini',
            '  development-linux',
            '  development-macos',
        ]);
        expect(spots).toContain('mac-mini-old');
    });

    test('a value resolves to the nearest level, said from where it comes', () => {
        // Given - Network: All machines, the old Mac mini, and web-server's own
        const { devices, extension } = demo();
        const network = extension('network');
        const web = spotOf(devices, 'web-server');
        const linux = spotOf(devices, 'development-linux');

        // When - two machines are resolved
        const own = web === undefined ? undefined : resolvedAt(network, web);
        const inherited = linux === undefined ? undefined : resolvedAt(network, linux);

        // Then - web-server's own value is changed here; development-linux takes All machines'
        expect(own?.value).toBe('Port 8080 shared on the tailnet');
        expect(own === undefined || web === undefined ? '' : originOf(own, devices)).toBe(
            'changed here',
        );
        expect(inherited === undefined ? '' : originOf(inherited, devices)).toBe(
            'from All machines',
        );
    });

    test('a value set for a device says its device, and an extension of devices alone never resolves on a machine', () => {
        // Given - Keep awake, set for the Mac mini, devices only
        const { devices, extension } = demo();
        const awake = extension('awake');
        const mini = spotOf(devices, 'mac-mini');
        const linux = spotOf(devices, 'development-linux');

        // Then - the device holds it here, the machine has none
        expect(mini === undefined ? undefined : resolvedAt(awake, mini)?.value).toBe(
            'Until 18:00, then while machines run',
        );
        expect(linux === undefined ? 'none' : (resolvedAt(awake, linux) ?? 'none')).toBe('none');
        expect(mini === undefined ? '' : ownLevel(mini, true)).toBe('device:mac-mini');
        expect(linux === undefined ? '' : ownLevel(linux, false)).toBe('development-linux');
    });

    test('each level is named as the demo names it', () => {
        // Given - the demo's devices
        const { devices } = demo();

        // Then - all machines, a device with or without its machines, one machine only
        expect(levelName('all', devices, false)).toBe('All machines');
        expect(levelName('device:mac-mini', devices, false)).toBe('Mac mini and its machines');
        expect(levelName('device:mac-mini', devices, true)).toBe('Mac mini');
        expect(levelName('web-server', devices, false)).toBe('web-server only');
    });

    test('a value set at one level reaches every place under it, except those that keep their own', () => {
        // Given - Network, changed on web-server
        const { devices, extension } = demo();
        const network = extension('network');

        // When - a value is set for the MacBook Pro and its machines, then for the Mac mini
        const reach = reachOf(network, 'device:macbook-pro', devices);
        const mini = reachOf(network, 'device:mac-mini', devices);

        // Then - web-server keeps its own and its device takes it; the whole Mac mini takes the other
        expect([reach.keep, reach.get]).toStrictEqual([['web-server'], ['macbook-pro']]);
        expect([mini.keep, mini.get.includes('development-linux')]).toStrictEqual([[], true]);
        expect([
            targetOf(network, 'device:mac-mini', devices),
            targetOf(network, 'device:macbook-pro', devices),
        ]).toStrictEqual(['Mac mini and its 4 machines', 'MacBook Pro and its 1 machine']);
    });

    test('the level above a place is the value it falls back to', () => {
        // Given - Network
        const { devices, extension } = demo();
        const network = extension('network');

        // Then - web-server falls back to All machines; All machines has nothing above
        expect(aboveOf(network, 'web-server', devices)).toBe('Tailnet only, no public port');
        expect(aboveOf(network, 'all', devices)).toBeUndefined();
    });

    test('a level set or removed is one call, its line formed by commandOf', () => {
        // Given - Accounts
        const set = setCall('accounts', 'device:mac-mini', 'GitHub only');
        const own = setCall('accounts', 'development-linux', 'Its own GitHub sign-in');
        const unset = unsetCall('accounts', 'device:mac-mini');

        // Then - the demo's command lines
        expect(commandOf(set, BUILT)).toStrictEqual({
            line: 'spwn settings set accounts "GitHub only" --on mac-mini --with-machines',
        });
        expect(commandOf(own, BUILT)).toStrictEqual({
            line: 'spwn settings set accounts "Its own GitHub sign-in" --on development-linux',
        });
        expect(commandOf(unset, BUILT)).toStrictEqual({
            line: 'spwn settings unset accounts --on mac-mini --with-machines',
        });
    });

    test('the tree of an extension: All machines, each device and its machines, a value where it is set', () => {
        // Given - Backups: the Mac mini holds its own, two machines theirs
        const { devices, extension } = demo();

        // When - its tree is formed
        const rows = treeOf(extension('backups'), devices);

        // Then - nothing for All machines; the Mac mini's own value says it is its alone
        expect(rows[0]).toMatchObject({
            level: 'all',
            name: 'All machines',
            set: false,
            value: 'Not set',
        });
        expect(rows[1]).toMatchObject({
            depth: 1,
            level: 'device:mac-mini',
            set: true,
            value: 'Time Machine, every hour · Mac mini only',
        });
        expect(rows.find((one) => one.level === 'development-linux')).toMatchObject({
            depth: 2,
            set: true,
            value: 'Every night at 03:00, 7 kept',
        });
    });

    test('a machine under a devices-only extension does not apply, and its value is inherited elsewhere', () => {
        // Given - Keep awake and Network
        const { devices, extension } = demo();

        // When - their trees are formed
        const awake = treeOf(extension('awake'), devices);
        const network = treeOf(extension('network'), devices);

        // Then - a machine says it does not apply; an inherited value says where from
        expect(awake.find((one) => one.level === 'development-linux')).toMatchObject({
            applies: false,
            value: 'Does not apply',
        });
        expect(network.find((one) => one.level === 'development-linux')).toMatchObject({
            set: false,
            value: 'Tailnet only, no public port · from All machines',
        });
    });

    test('an extension whose levels are not served has no tree and resolves nowhere', () => {
        // Given - the fleet as the engine serves it
        const { devices, extension } = demo('unserved');
        const linux = spotOf(devices, 'development-linux');

        // Then - nothing resolves, nothing is drawn as a level
        expect(treeOf(extension('network'), devices)).toStrictEqual([]);
        expect(
            linux === undefined ? 'none' : (resolvedAt(extension('network'), linux) ?? 'none'),
        ).toBe('none');
    });
});
