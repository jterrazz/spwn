import { describe, expect, test } from 'vitest';

import { servedOf, UNSERVED } from '../../../../../../application/fleet/read.ts';
import { NB } from '../../../../../../application/fleet/said.ts';
import type { Tabbed } from '../../../shell/modules.ts';
import { differOf } from '../../../tabs/machinefile/picked.ts';
import { factsOf, failingOf, makerFact, primaryOf, seatOf, stateOf } from '../machine.ts';
import type { Seat } from '../machine.ts';
import { keptFrom, tabItemsOf } from '../tabs.ts';
import { fleetOf, once, STAND_INS } from './fixture.tsx';

const FLEET = fleetOf();
const DEVICES = once(FLEET.devices);
const LIBRARY = once(FLEET.library);
const EXTENSIONS = once(FLEET.extensions);
const HEALTH = once(FLEET.health);

function seat(id: string): Seat {
    const found = seatOf(DEVICES, id);
    if (found === undefined) {
        throw new Error(`the fixture holds ${id}`);
    }
    return found;
}

function primary(id: string, chosen: Readonly<Record<string, boolean>> = {}) {
    const place = seat(id);
    return primaryOf(place, stateOf(place, undefined), differOf(HEALTH, id, chosen), undefined);
}

const said = (id: string): readonly string[] =>
    factsOf(seat(id), stateOf(seat(id), undefined), LIBRARY).map((fact) =>
        fact.kind === 'text' ? fact.text : fact.label,
    );

describe('machine', () => {
    test('is found as a device or as a machine on one, and an unknown name is no place', () => {
        // Given - the fixture's devices
        const unknown = 'tmp-bench8';

        // Then - each kind is found with its device
        expect(seat('mac-mini').kind).toBe('device');
        expect(seat('domekitchen-linux')).toMatchObject({
            device: { id: 'mac-mini' },
            kind: 'machine',
        });
        expect(seatOf(DEVICES, unknown)).toBeUndefined();
    });

    test('names a shipped Machinefile by its title, a file of a project by its name, and its system once', () => {
        // Given - a machine that follows each, and one whose title already says its system
        const [shipped] = LIBRARY;
        const place = seat('domekitchen-linux');
        if (place.kind !== 'machine' || shipped === undefined) {
            throw new Error('the fixture holds a machine and a Library');
        }
        const facts = (machinefile: string, title: string) => {
            const machine = { ...place.machine, machinefile, system: 'macos' as const };
            const entry = { ...shipped, id: '@spwn/developer', name: '@spwn/developer', title };
            const listed = 'machines/nightly-tests.yaml';
            const { title: _, ...own } = { ...shipped, id: listed, name: listed };
            const check = { ...entry, id: '@spwn/disk', kind: 'check', title: 'Free disk' };
            const word = stateOf({ ...place, machine }, undefined);
            return factsOf({ ...place, machine }, word, [check, entry, own])
                .slice(0, 2)
                .map((fact) => (fact.kind === 'text' ? fact.text : fact.label));
        };

        // Then - no source name and no folder is read
        expect(facts('@spwn/developer', 'Developer')).toStrictEqual(['Developer', 'macOS']);
        expect(facts('@spwn/disk', 'Developer')).toStrictEqual(['disk', 'macOS']);
        expect(facts('machines/ios-build.yaml', 'Developer')).toStrictEqual([
            'ios-build.yaml',
            'macOS',
        ]);
        expect(facts('machines/nightly-tests.yaml', 'Developer')).toStrictEqual([
            'nightly-tests.yaml',
            'macOS',
        ]);
        expect(facts('@spwn/developer', 'macOS developer')).toStrictEqual([
            'macOS developer',
            'Mac mini',
        ]);
    });

    test('says its facts in three slots, a fact the source does not serve left out whole', () => {
        // Given - the fixture's library
        expect(LIBRARY.length).toBeGreaterThan(0);

        // Then - a machine names its Machinefile, its device and its uptime; a device its model
        expect(said('domekitchen-linux')).toStrictEqual([
            "Software developer's computer",
            'Linux',
            'Mac mini',
            `up 3${NB}d`,
        ]);
        expect(said('mac-mini')).toStrictEqual([
            'Spwn device',
            `M4 Pro · 14 cores · 64${NB}GB`,
            `up 12${NB}d`,
        ]);
        expect(said('mac-mini-old')).toStrictEqual(['Spwn device', `M2 · 8 cores · 16${NB}GB`]);
        expect(said('tmp-bench9')).toStrictEqual(['Build bench', 'Linux', 'Mac mini']);
    });

    test('says since when a place is away and what to check, on the device and on its machine', () => {
        // Given - the old Mac mini, which does not answer, and its machine
        const away = ['mac-mini-old', 'strand-superstructure'];

        // Then - the device and its machine
        expect(
            away.map((id) => {
                const state = stateOf(seat(id), undefined);
                return [state.key, state.label, state.sub];
            }),
        ).toStrictEqual([
            [
                'away',
                'Away since Dec 10',
                'Check that it is on, awake and connected to the network, then try again.',
            ],
            [
                'away',
                'Away since Dec 10',
                'Mac mini (old) is away. Check that it is on, awake and connected to the network, then try again.',
            ],
        ]);
    });

    test('sets its first verb by its state', () => {
        // Given - the primary verb of each kind of place
        const places = [
            'mac-mini',
            'mac-mini-old',
            'tmp-bench9',
            'tmp-desktop7-build',
            'domekitchen-macos',
            'domekitchen-linux',
            'strand-superstructure',
        ];

        // Then - spawn on a device that answers, try the one away again, or the one a machine is on, start a stopped machine, restart a silent one, apply what differs
        expect(
            places.map((id) => {
                const verb = primary(id);
                return verb === undefined
                    ? ''
                    : `${verb.label}${verb.kind === 'act' ? ` ${verb.call.name}` : ''}`;
            }),
        ).toStrictEqual([
            'Spawn here',
            'Try again devices.reach',
            'Start machines.start',
            'Restart machines.restart',
            'Apply 2 changes… machinefile.apply',
            '',
            'Try again devices.reach',
        ]);
    });

    test('applies only the programs the Machinefile tab did not keep, and closes its Apply when every one is kept', () => {
        // Given - domekitchen-macos with Node kept, then with Node and xcodes kept
        const one = primary('domekitchen-macos', { Node: false });
        const none = primary('domekitchen-macos', { Node: false, xcodes: false });

        // Then - the one left is applied alone; with none left the verb stays, closed
        expect(one).toStrictEqual({
            call: {
                inputs: { machines: ['domekitchen-macos'], only: ['xcodes'] },
                name: 'machinefile.apply',
            },
            kind: 'act',
            label: 'Apply 1 change…',
        });
        expect(none).toMatchObject({ label: 'Apply 0 changes…', none: true });
        expect(primary('domekitchen-macos')).not.toHaveProperty('none');
    });

    test('lists its tabs from the registry: Overview, its own, a divider, then the extensions', () => {
        // Given - the tabs of a machine and of a device
        const tabs = (id: string) =>
            tabItemsOf(STAND_INS, seat(id), EXTENSIONS, failingOf(HEALTH, id)).map(
                (item) => `${item.id}${item.count === undefined ? '' : `(${String(item.count)})`}`,
            );

        // Then - the demo's order, the failing check counted on the Machinefile tab
        expect(tabs('domekitchen-linux')).toStrictEqual([
            'overview',
            'machinefile(1)',
            'accounts',
            'usage',
            'storage',
            'network',
            'servers',
        ]);
        expect(tabs('mac-mini')).toStrictEqual([
            'overview',
            'machinefile(1)',
            'machines',
            'accounts',
            'usage',
            'storage',
            'network',
            'awake',
            'servers',
        ]);
        expect(tabs('strand-superstructure').slice(-1)).toStrictEqual(['servers']);
        expect(
            tabItemsOf([], seat('mac-mini'), EXTENSIONS, 1).map((item) => item.id),
        ).toStrictEqual(['overview', ...EXTENSIONS.filter((one) => one.tab).map((one) => one.id)]);
    });

    test('lists no tab the fleet does not serve, and a tab for each served extension with a page', () => {
        // Given - the engine's extensions by the engine's names, Activity and Ports drawn under Usage and Network
        const served = [
            'accounts',
            'activity',
            'awake',
            'automations',
            'ports',
            'servers',
            'storage',
        ];
        const engine = served.map((id) => ({
            deviceOnly: UNSERVED,
            icon: 'cube',
            id,
            name: `${id.charAt(0).toUpperCase()}${id.slice(1)}`,
            summary: `What ${id} shows.`,
            tab: true,
        }));
        const tabs = tabItemsOf(STAND_INS, seat('mac-mini'), engine, 0);

        // Then - the served ones alone, Automations included, and never an unserved tab
        expect(
            tabs
                .filter((item) => item.extension)
                .map((item) => item.id)
                .toSorted(),
        ).toStrictEqual([
            'accounts',
            'automations',
            'awake',
            'network',
            'servers',
            'storage',
            'usage',
        ]);
        expect(tabs.map((item) => item.id)).not.toContain('backups');
        expect(tabs.find((item) => item.id === 'usage')?.label).toBe('Activity');
        expect(tabs.find((item) => item.id === 'network')?.label).toBe('Ports');
    });

    test('a tab that is not for a machine is not listed there, and its address says whom it is for', () => {
        // Given - the tab of an extension for Macs, on a Linux machine and on a Mac
        const [served] = EXTENSIONS;
        if (served === undefined) {
            throw new Error('the fixture serves an extension');
        }
        const automations = { ...served, id: 'automations', name: 'Automations' };
        const module = {
            applies: ({ device, system }: Tabbed) => device || system === 'macos',
            id: 'automations',
            kind: 'extension' as const,
            only: 'Macs',
            Tab: () => null,
        };
        const seen = ['domekitchen-linux', 'mac-mini'].map((id) => [
            tabItemsOf([module], seat(id), [automations], 0).some((one) => one.id === module.id),
            keptFrom([module], seat(id), [automations], module.id),
        ]);

        // Then - listed on the Mac alone
        expect(seen).toStrictEqual([
            [false, 'Automations is for Macs.'],
            [true, undefined],
        ]);
    });

    test('a machine another made names it as it is now, and a deleted one as it was, opening nothing', () => {
        // Given - a machine made by one of its Mac, by a deleted one of that id, by one nobody lists, and by a person
        const place = seat('domekitchen-linux');
        const [other] = (servedOf(place.device.machines) ?? []).slice(1);
        if (place.kind !== 'machine' || other === undefined) {
            throw new Error('the fixture holds two machines');
        }
        const made = (maker?: object) =>
            makerFact({ ...place, machine: { ...place.machine, ...maker } }, '14:02');
        const maker = { creation: 'x@1', id: other.id, name: 'before' };

        // Then - a link only to the one that is there
        const route = { machine: other.id, page: 'machine', tab: 'overview' };
        const fact = { kind: 'made', when: '14:02' };
        expect(made({ maker })).toStrictEqual([{ ...fact, label: other.name, route }]);
        expect(made({ maker: { ...maker, gone: true } })).toStrictEqual([
            { ...fact, label: 'before (deleted)' },
        ]);
        expect(made({ maker: { ...maker, id: 'nobody' } })).toStrictEqual([
            { ...fact, label: 'before' },
        ]);
        expect(made()).toStrictEqual([]);
    });
});
