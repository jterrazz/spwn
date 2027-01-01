import { describe, expect, test } from 'vitest';

import type { Device, LibraryEntry } from '../../../../../application/fleet/model.ts';
import { UNSERVED } from '../../../../../application/fleet/read.ts';
import { deviceState, spawnsOn } from '../../../../../application/fleet/rules.ts';
import { primaryOf } from '../../pages/machine/machine.ts';
import { foundIn } from '../found.ts';
import { nothingOf } from '../notice.tsx';
import type { Spawn } from '../spawning.ts';
import {
    fitOf,
    freshName,
    normalName,
    planOf,
    reachable,
    refusedSpawn,
    spawnable,
    spawnCall,
    submitting,
    weighed,
} from '../spawning.ts';
import { aroundIn, fleetOf } from './world.ts';

const { view: demo } = aroundIn(fleetOf());

// value: the devices of the demo as an engine that says what macOS keeps for itself would give them: no engine does yet.
const view = {
    ...demo,
    devices: demo.devices.map((one) => ({ ...one, kept: one.id === 'macbook-pro' ? 11 : 9 })),
};

function entryOf(id: string): LibraryEntry {
    const found = spawnable(view).find((one) => one.id === id);
    if (found === undefined) {
        throw new Error(`no Machinefile ${id}`);
    }
    return found;
}

function studio(more: Partial<Device>): Device {
    const [mac] = view.devices;
    if (mac === undefined) {
        throw new Error('the fixture holds a Mac');
    }
    const unread = { lastSeen: UNSERVED, machines: UNSERVED, reach: UNSERVED };
    return {
        ...mac,
        ...unread,
        id: 'linked:studio',
        linked: true,
        local: false,
        name: 'studio',
        ...more,
    };
}

const BASE: Spawn = {
    count: 1,
    device: 'mac-mini',
    request: undefined,
    machinefile: 'webdev',
    name: '',
};

function remaining(): void {
    // Given - a numbered batch starts at lab-7
    const file = entryOf('webdev');
    const first = submitting(view, file, { ...BASE, name: 'lab-7', count: 3 });

    // When - let one more machine finish before each disk failure
    const retry = refusedSpawn(first, 'Disk full', 1);

    // Then - each retry keeps the original numbers and excludes every completed machine
    expect(spawnCall(view, file, retry, 'engine').inputs.names).toStrictEqual(['lab-8', 'lab-9']);
    const last = refusedSpawn(submitting(view, file, retry), 'Disk full', 1);
    expect(last.refusal).toBe('Created lab-7, lab-8. Disk full');
    expect(spawnCall(view, file, last, 'engine').inputs.names).toStrictEqual(['lab-9']);
}

describe('spawning', () => {
    test('a numbered batch preserves the failed and unattempted names across retries', remaining);

    test('a host entry stays out, while a shared file remains reusable', () => {
        // Given - the fleet of the demo
        const devices = view.devices.map((device) => ({ ...device, machinefile: 'webdev' }));
        // Then - a host can follow a shared file without claiming it
        expect(spawnable({ ...view, devices }).map((one) => one.id)).toContain('webdev');
        expect(spawnable(view).map((one) => one.id)).not.toContain('host');
    });

    test('a name is proposed past every machine that has it', () => {
        // Given - domekitchen-linux exists, so does no development-1
        const entry = entryOf('webdev');

        // Then - the proposal is the first number free
        expect(freshName(view, entry)).toMatch(/-1$/u);
    });

    test('a proposed name keeps lowercase letters, digits and single dashes', () => {
        // Given - a proposed name includes spaces, underscores or a leading dash
        // Then - words are separated by a single dash and the first character is a letter
        expect(normalName('My  Bench__2')).toBe('my-bench-2');
        expect(normalName('-x')).toBe('x');
    });

    test('a name that exists is refused and the next free one is proposed', () => {
        // Given - the fleet of the demo
        // When - the owner types a name a machine already has
        const weighs = weighed(view, entryOf('webdev'), { ...BASE, name: 'domekitchen-linux' });

        // Then - the spawn is closed, and the alternative is free
        expect(weighs.bad).toBe(true);
        expect(weighs.taken).toBe('domekitchen-linux');
        expect(weighs.alternative).toBe('domekitchen-linux-2');
    });

    test('three machines are named in a row from the one typed', () => {
        // Given - a batch of three starts at web-4
        const weighs = weighed(view, entryOf('webdev'), { ...BASE, count: 3, name: 'web-4' });
        // Then - the new names start at four and preserve the prefix
        expect(weighs.names).toStrictEqual(['web-4', 'web-5', 'web-6']);
    });

    test('what does not fit on the device is refused, and a name ending with a dash too', () => {
        // Given - the MacBook Pro lacks room for three guests and web- ends in a dash
        // Then - the plan distinguishes a capacity refusal from an invalid name
        expect(
            weighed(view, entryOf('webdev'), { ...BASE, count: 3, device: 'macbook-pro' }).over,
        ).toBe(true);
        expect(weighed(view, entryOf('webdev'), { ...BASE, name: 'web-' }).bad).toBe(true);
    });

    test('a spawn is one call, its machines counted', () => {
        // Given - two web guests should start at web-7 on the Mac mini
        // Then - one request targets the Mac mini and includes both numbered names
        expect(
            spawnCall(view, entryOf('webdev'), { ...BASE, count: 2, name: 'web-7' }, 'fixture'),
        ).toStrictEqual({
            inputs: {
                count: '2',
                machinefile: 'software-developer',
                name: 'web-7',
                names: ['web-7', 'web-8'],
                on: 'mac-mini',
            },
            name: 'machines.create',
        });
    });

    test('a Machinefile fits the roomiest device that answers', () => {
        // Given - the MacBook Pro has the most available capacity
        // Then - the MacBook Pro has room for this Machinefile
        expect(fitOf(view, entryOf('webdev'))).toStrictEqual({ device: 'macbook-pro', fits: true });
    });

    test('the plan promises only a stopped machine', () => {
        // Given - the Library as the engine serves it
        const served = aroundIn(fleetOf('unserved')).view;
        const entry = spawnable(served)[0];

        // Then - no figure is guessed
        expect(
            entry === undefined ? [] : planOf(entry, 'Mac mini', 1).map((line) => line.title),
        ).toStrictEqual(['Creates a stopped machine on Mac mini', 'After creation']);
    });

    test('a spawn with nothing to spawn from says why in words', () => {
        // Given - a view with no Library read, then one whose devices do not answer
        // Then - each says its reason
        expect(nothingOf({ ...view, library: [] })).toContain('Machinefiles have not loaded yet');
        expect(nothingOf({ ...view, devices: [] })).toBe(
            'No device answers, so there is nowhere to spawn a machine.',
        );
    });

    test('a linked Mac that answers is offered no machine to make', () => {
        // Given - one that answered beside this Mac
        const on = studio({ reach: 'ok' });
        const around = { ...view, devices: [...view.devices.slice(0, 1), on] };
        const place = { device: on, kind: 'device' } as const;

        // Then - nothing spawns there, from its page, the sheet or the search
        expect(spawnsOn(on)).toBe(false);
        expect(reachable(around).map((one) => one.id)).not.toContain('linked:studio');
        expect(
            primaryOf(place, deviceState(on), { applied: [], count: 0 }, undefined),
        ).toBeUndefined();
        const rows = foundIn(around, [], 'studio').map((row) => row.label);
        expect(rows.some((label) => label.startsWith('Spawn here'))).toBe(false);
        expect(rows).toContain('Unlink studio…');
    });
});
