import { component } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Follow, Read } from '../../../../../application/fleet/read.ts';
import {
    clock,
    FLEET,
    heard,
    holding,
    last,
    line,
} from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { engineFleet } from '../../../../outbound/engine/fleet/fleet.ts';
import { fixtureFleet } from '../../../../outbound/fixture/fleet.ts';
import type { Variant } from '../../../../outbound/fixture/world.ts';
import { shellOf } from '../fleet.ts';
import type { Heard } from '../fleet.ts';
import { Tree } from '../tree.tsx';

function heardOnce<T>(follow: Follow<T>): Read<T> {
    let got: Read<T> = { kind: 'waiting' };
    const stop = follow((read) => {
        got = read;
    });
    stop();
    return got;
}

function heardOf(fleet: Fleet): Heard {
    return {
        devices: heardOnce(fleet.devices),
        engine: heardOnce(fleet.engine),
        extensions: heardOnce(fleet.extensions),
        health: heardOnce(fleet.health),
        library: heardOnce(fleet.library),
        needs: heardOnce(fleet.needs),
        operations: heardOnce(fleet.operations),
    };
}

function fixture(variant: Variant): Fleet {
    return fixtureFleet({ timer: { after: () => () => undefined }, variant });
}

describe('fleet', () => {
    test('forms the frame of the demo from the fixture: its devices, their machines, the needs of now', () => {
        // Given - the demo's fleet as the fixture answers it
        const view = shellOf(heardOf(fixture('drawn')), Date.parse('2026-12-13T14:00:00'));

        // Then - three devices in their order, the Mac mini's machines with their tones, amber where a check fails or a need waits now
        expect(
            view.devices.map((device) => [device.name, device.reach, device.local]),
        ).toStrictEqual([
            ['Mac mini', 'ok', true],
            ['MacBook Pro', 'ok', false],
            ['Mac mini (old)', 'away', false],
        ]);
        expect(
            view.devices[0]?.machines.map((machine) => [machine.id, machine.icon, machine.tone]),
        ).toStrictEqual([
            ['development-linux', 'code', 'warn'],
            ['development-macos', 'term', 'warn'],
            ['tmp-bench4', 'wrench', 'off'],
            ['tmp-desktop1-build', 'wrench', 'warn'],
        ]);
        expect([view.now, view.engine]).toStrictEqual([
            3,
            { pose: 'look', said: 'Engine ready · 1.0.0-beta.5' },
        ]);
    });

    test('draws nothing the engine does not serve from the fixture, and nothing before a first answer', () => {
        // Given - a fleet that has answered nothing yet
        const waiting: Read<never> = { kind: 'waiting' };
        const view = shellOf(
            {
                devices: waiting,
                engine: waiting,
                extensions: waiting,
                health: waiting,
                library: waiting,
                needs: waiting,
                operations: waiting,
            },
            0,
        );

        // Then - no device, no need, the engine still connecting
        expect(view).toStrictEqual({
            devices: [],
            engine: { pose: 'sleep', said: 'Engine connecting' },
            extensions: {},
            machinefiles: {},
            now: 0,
            running: [],
        });
    });

    test('a paired device whose reach the engine does not serve is drawn Remote and unmeasured, never Unreachable', async () => {
        // Given - the engine adapter, its watch telling this device and devices.list one paired device
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).devices);
        engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
        engine.of('devices.list')[0]?.tell(
            line({
                answer: {
                    broken: [],
                    changed: false,
                    devices: [
                        {
                            channels: [],
                            fingerprint: 'SHA256:x',
                            name: 'macbook-pro',
                            paired: '2026-12-01T00:00:00Z',
                        },
                    ],
                    fingerprint: 'SHA256:y',
                    unchecked: false,
                },
            }),
        );

        // When - the shell forms its frame from what the adapter told
        const waiting: Read<never> = { kind: 'waiting' };
        const view = shellOf(
            {
                devices: last(reads) ?? waiting,
                engine: waiting,
                extensions: waiting,
                health: waiting,
                library: waiting,
                needs: waiting,
                operations: waiting,
            },
            Date.parse('2026-12-13T14:00:00'),
        );
        const result = await component.render(
            <Tree at="#/overview" devices={view.devices} open={() => undefined} />,
        );

        // Then - the paired device is unmeasured with no machine rows, drawn Remote with no Unreachable mark
        expect(
            view.devices.map((device) => [device.name, device.reach, device.machines.length]),
        ).toStrictEqual([
            ['Mac mini', 'ok', 2],
            ['macbook-pro', 'unmeasured', 0],
        ]);
        expect(result.content.text).toMatch(/macbook-proRemote/u);
        expect(result.html.text).not.toContain('Unreachable');
        expect(result.html.text).not.toContain('ni host away');
    });
});
