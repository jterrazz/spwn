import { describe, expect, test } from 'vitest';

import type { Device, Machine } from '../../../../../../application/fleet/model.ts';
import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import { NB } from '../../../../../../application/fleet/said.ts';
import { fleetOf, once } from '../../machine/__tests__/fixture.tsx';
import { checksTile, lastChecked, roomOf, rulesTile, verdictAge } from '../post.ts';

const NOW = Date.parse('2026-12-13T10:00:00Z');

const [MAC] = once(fleetOf().devices);

function mac(machines: readonly Partial<Machine>[], more: Partial<Device> = {}): Device {
    const known = MAC?.machines;
    const one = Array.isArray(known) ? (known as readonly Machine[])[0] : undefined;
    if (MAC === undefined || one === undefined) {
        throw new Error('the fixture holds a Mac and a machine');
    }
    const drawn = machines.map((each) => ({ ...one, power: 'running' as const, ...each }));
    return { ...MAC, kept: UNSERVED, machines: drawn, memory: 64, ...more };
}

const DEV = { colour: '--k2', id: 'dev', memory: 8, name: 'dev' };
const CHARTS = { colour: '--k1', id: 'charts', memory: 16, name: 'charts' };

describe('post', () => {
    test('nothing read says so in words: the tiles carry no figure, and the last check no dash', () => {
        // Given - no checks, no rules and no journal read, then a check read two minutes ago
        const checked = NOW - 120_000;

        // Then - each tile its sentence, the last check a sentence until one is read
        expect(checksTile(undefined)).toStrictEqual({
            measured: false,
            said: 'The checks are not read yet.',
        });
        expect(rulesTile(undefined, undefined, NOW)).toStrictEqual({
            measured: false,
            said: 'The rules are not read yet.',
        });
        expect(lastChecked(undefined, NOW)).toBe('No check is read yet');
        expect(lastChecked(checked, NOW)).toBe(`Last check 2${NB}min ago`);
    });

    test('a calm verdict older by its list than by its checks says when the list was read, never that it was checked', () => {
        // Given - checks read two minutes ago, the needs read now, then an hour ago
        const health = [
            {
                at: NOW - 120_000,
                checks: [],
                device: 'this-mac',
                machine: 'this-mac',
                machinefile: '',
            },
        ];
        const said = [NOW, NOW - 3_600_000].map((at) =>
            verdictAge(health, { at, kept: false, kind: 'read', value: [] }, NOW),
        );

        // Then - the checks date the first, the list the second
        expect(said[0]).toBe(`Last check 2${NB}min ago`);
        expect(said[1]).toMatch(/^List read at \d\d:00$/u);
    });

    test('the room draws each running machine in its colour, and says what was given while nobody measures what macOS keeps', () => {
        // Given - a Mac of 64 GB, two machines on it, and no share kept for macOS
        const room = roomOf(mac([DEV, CHARTS]), []);

        // Then - given, never free
        expect(room.segments).toStrictEqual([
            { name: `dev · 8${NB}GB`, share: 0.125, slot: 'k2' },
            { name: `charts · 16${NB}GB`, share: 0.25, slot: 'k1' },
        ]);
        expect(room.given).toBe(`24${NB}GB given of 64${NB}GB`);
        expect(JSON.stringify([room.free, room.given])).not.toContain('free');
    });

    test('the room says no sum with nothing given or with a size unread, and says what is free where the share kept is known', () => {
        // Given - an empty Mac, one with a size not read yet, or none read at all
        const rooms = [
            mac([]),
            mac([DEV, { ...CHARTS, memory: UNSERVED }]),
            mac([{ ...DEV, memory: UNSERVED }]),
        ].map((device) => roomOf(device, []).given);

        // Then - none of them says a sum, and one that says what it keeps says what is free instead
        expect(rooms).toStrictEqual([undefined, undefined, undefined]);
        const known = roomOf(mac([DEV], { kept: 12 }), []);
        expect([known.free, known.given]).toStrictEqual([`44${NB}GB memory free`, undefined]);
    });
});
