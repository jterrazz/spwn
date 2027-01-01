import { describe, expect, test } from 'vitest';

import { parsed } from '../../../../../application/routes/route.ts';
import { crumbs } from '../crumbs.ts';
import { engineName } from '../view.ts';
import { SHOWN } from './shown.ts';

const at = (hash: string) => crumbs(parsed(hash).route, SHOWN);

describe('crumbs', () => {
    test('walks a machine from its device to its tab, each step but the last a way back', () => {
        // Given - the Usage tab of web-server, on the MacBook Pro

        // Then - the device, the machine, the tab named by its extension
        expect(at('#/machine/web-server/usage')).toStrictEqual([
            { label: 'Devices', to: { page: 'devices' } },
            {
                label: 'MacBook Pro',
                to: { machine: 'macbook-pro', page: 'machine', tab: 'overview' },
            },
            {
                label: 'web-server',
                to: { machine: 'web-server', page: 'machine', tab: 'overview' },
            },
            { label: 'Usage' },
        ]);
    });

    test('names the tab shown even when the fleet has not said its extensions', () => {
        // Given - the Automations tab of a device, in a view whose extensions are not read
        const unread = { ...SHOWN, extensions: {} };

        // Then - the last crumb names Automations, never Overview
        expect(crumbs(parsed('#/machine/mac-mini/automations').route, unread).at(-1)).toStrictEqual(
            {
                label: 'Automations',
            },
        );
    });

    test('names a device alone before its tab, and a sub-page under the Command post', () => {
        // Given - the Machines tab of a device, and Health

        // Then - a device has no device above it, Health is under the Command post
        expect(at('#/machine/mac-mini/machines')).toStrictEqual([
            { label: 'Devices', to: { page: 'devices' } },
            { label: 'Mac mini', to: { machine: 'mac-mini', page: 'machine', tab: 'overview' } },
            { label: 'Guests' },
        ]);
        expect(at('#/overview/health')).toStrictEqual([
            { label: 'Home', to: { page: 'overview', query: {} } },
            { label: 'Health' },
        ]);
    });

    test('names a Machinefile under the Library, and a page by its name alone', () => {
        // Given - a Machinefile of the Library, then the pages that stand alone

        // Then - the Machinefile's own name, then the plain pages
        expect(at('#/library/webdev')).toStrictEqual([
            { label: 'Machinefiles', to: { page: 'build', query: {} } },
            { label: "Software developer's computer" },
        ]);
        expect(at('#/library/macos-xcode')).toStrictEqual([
            { label: 'Machinefiles', to: { page: 'build', query: {} } },
            { label: 'macos-xcode' },
        ]);
        expect(
            ['#/overview', '#/machines', '#/journal', '#/settings'].map((each) => at(each)),
        ).toStrictEqual([
            [{ label: 'Home' }],
            [{ label: 'Machines' }],
            [{ label: 'Settings', to: { page: 'settings' } }, { label: 'Journal' }],
            [{ label: 'Settings' }],
        ]);
    });

    test('names nothing for a machine the fleet does not hold', () => {
        // Given - a machine no device holds

        // Then - no crumb is invented
        expect(at('#/machine/gone/overview')).toStrictEqual([]);
    });

    test("says the engine's line, and how many needs wait now only when some do", () => {
        // Given - three needs of now, then one, then none

        // Then - three needs are said, none is silent
        expect(engineName(SHOWN)).toBe('Engine ready · 1.0.0-beta.5 · 3 needs you');
        expect(engineName({ ...SHOWN, now: 1 })).toBe('Engine ready · 1.0.0-beta.5 · 1 need you');
        expect(engineName({ ...SHOWN, now: 0 })).toBe('Engine ready · 1.0.0-beta.5');
    });

    test('a computer still being made is named under this device', () => {
        // Given - a page opened at the press, before the fleet lists its computer
        const making = { ...SHOWN, creating: { 'lab-2': 'Reverse engineer' } };
        const labels = crumbs(parsed('#/machine/lab-2/overview').route, making).map(
            (one) => one.label,
        );

        // Then - the name its owner gave it, never an empty path
        expect(labels.slice(-2)).toStrictEqual(['Reverse engineer', 'Overview']);
        expect(labels).toHaveLength(4);
    });
});
