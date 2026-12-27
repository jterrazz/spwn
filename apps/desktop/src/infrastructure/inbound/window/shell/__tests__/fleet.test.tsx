import { button, component } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Follow, Read } from '../../../../../application/fleet/read.ts';
import {
    clock,
    FLEET,
    heard,
    holding,
    last,
    line,
} from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { operationOf } from '../../../../outbound/engine/fleet/documents.ts';
import { engineFleet } from '../../../../outbound/engine/fleet/fleet.ts';
import { fixtureFleet } from '../../../../outbound/fixture/fleet.ts';
import type { Variant } from '../../../../outbound/fixture/world.ts';
import { shellOf } from '../fleet.ts';
import type { Heard } from '../fleet.ts';
import { Sidebar } from '../sidebar.tsx';
import { Tree } from '../tree.tsx';

function heardOnce<T>(follow: Follow<T>): Read<T> {
    let got: Read<T> = { kind: 'waiting' };
    const stop = follow((read) => {
        got = read;
    });
    stop();
    return got;
}

function told<T>(value: T): Read<T> {
    return { at: 0, kept: false, kind: 'read', value };
}

function valued<T>(read: Read<T>): T {
    if (read.kind !== 'read') {
        throw new Error('the fixture answers at once');
    }
    return read.value;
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
            ['domekitchen-linux', 'code', 'warn'],
            ['domekitchen-macos', 'term', 'warn'],
            ['tmp-bench9', 'wrench', 'off'],
            ['tmp-desktop7-build', 'wrench', 'warn'],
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

        // Then - no device, the needs unmeasured, the engine still connecting, the ghost breathing idle and never asleep
        expect(view).toStrictEqual({
            devices: [],
            engine: { pose: 'breath', said: 'Engine connecting' },
            extensions: {},
            machinefiles: {},
            now: null,
            reading: true,
            running: [],
        });
    });

    test('a paired device whose reach the engine does not serve is drawn Remote and unmeasured, never Away', async () => {
        // Given - the engine adapter, its watch telling this device and devices.list one paired device
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).devices);
        engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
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

        // Then - the paired device is unmeasured with no machine rows, drawn Remote with no Away mark
        expect(
            view.devices.map((device) => [
                device.name,
                device.reach,
                device.machines.length,
                device.unlisted,
            ]),
        ).toStrictEqual([
            ['Mac mini', 'ok', 2, undefined],
            ['macbook-pro', 'unmeasured', 0, true],
        ]);
        expect(result.content.text).toMatch(/macbook-pro Remote/u);
        expect(result.html.text).not.toContain('Away');
        expect(result.html.text).not.toContain('ni host away');
    });

    test('a folded Mac counts its machines, and one that answers without a list of them says nothing', async () => {
        // Given - this Mac, and a linked one that answers and whose machines nobody serves, both folded
        const fleet = heardOf(fixture('drawn'));
        const here = shellOf(fleet, 0).devices.find((one) => one.local);
        if (here === undefined) {
            throw new Error('the fixture holds this Mac');
        }
        const linked: typeof here = {
            ...here,
            id: 'studio',
            local: false,
            machines: [],
            name: 'Studio',
        };
        const saidOf = async (device: typeof here) => {
            let said = '';
            await component.render(
                <Tree at="#/overview" devices={[device]} open={() => undefined} />,
                async (visitor) => {
                    await visitor.click(button(`Hide the machines of ${device.name}`));
                    said = document.body.textContent;
                },
            );
            return said;
        };

        // Then - a count where it is known, and no 0 where it is not
        await expect(saidOf(here)).resolves.toMatch(
            new RegExp(`${String(here.machines.length)}$`, 'u'),
        );
        await expect(saidOf({ ...linked, unlisted: true })).resolves.toMatch(
            /Studio(?: Remote)?$/u,
        );
    });

    test('a spawn the engine tells, with no step start and no usual time, draws its current segment empty', async () => {
        // Given - the engine's own shape of a spawn on its second step, no start nor usual length served
        const spawn = operationOf({
            by: 'owner',
            call: 'machines.create',
            cancellable: true,
            id: 'op-1',
            label: 'Spawning domekitchen-linux',
            started: Date.parse('2026-12-13T13:00:00'),
            state: 'running',
            steps: [
                { name: 'Fetch image', state: 'done' },
                { name: 'Boot', state: 'running' },
                { name: 'Provision', state: 'pending' },
            ],
            target: { kind: 'machine', name: 'domekitchen-linux' },
        });
        const waiting: Read<never> = { kind: 'waiting' };

        // When - the shell forms its frame from the fixture's devices and that spawn, an hour later
        const fleet = heardOf(fixture('drawn'));
        const view = shellOf(
            { ...fleet, needs: waiting, operations: told([spawn]) },
            Date.parse('2026-12-13T14:00:00'),
        );
        const spawning = view.devices[0]?.machines.find(
            (machine) => machine.id === 'domekitchen-linux',
        )?.spawning;
        const result = await component.render(
            <Tree at="#/overview" devices={view.devices} open={() => undefined} />,
        );

        // Then - the line stands on Boot with nothing filled, never a full or estimated segment
        expect(spawning?.at).toBe(1);
        expect(spawning?.running).toBe(0);
        expect(result.html.text).toMatch(
            /<i class="now" title="Boot"[^>]*><b style="width: 0%;?"><\/b>/u,
        );
    });

    test('a spawn just done ripples the dot of its machine if it runs, and no longer once the moment has passed', async () => {
        // Given - the engine's own shape of two spawns that ended with every step done, one of a machine left stopped
        const ended = Date.parse('2026-12-13T14:00:00');
        const made = {
            by: 'owner',
            call: 'machines.create',
            cancellable: false,
            ended,
            label: 'Spawning',
            started: ended - 60_000,
            state: 'done',
            steps: [
                { name: 'Fetch image', state: 'done' },
                { name: 'Boot', state: 'done' },
            ],
        };
        const spawns = ['domekitchen-linux', 'tmp-bench9'].map((name) =>
            operationOf({ ...made, id: name, target: { kind: 'machine', name } }),
        );
        const fleet = { ...heardOf(fixture('drawn')), operations: told(spawns) };

        // When - the shell forms its frame a moment after the end, then two seconds after
        const soon = shellOf(fleet, ended + 500);
        const later = shellOf(fleet, ended + 2000);
        const result = await component.render(
            <Tree at="#/overview" devices={soon.devices} open={() => undefined} />,
        );
        const rippling = (view: typeof soon): string[] =>
            view.devices.flatMap((device) =>
                device.machines.filter((one) => one.spawned === true).map((one) => one.id),
            );

        // Then - only the machine that runs ripples, in green, and only in the moment after its spawn
        expect(rippling(soon)).toStrictEqual(['domekitchen-linux']);
        expect(rippling(later)).toStrictEqual([]);
        expect(result.html.text.match(/class="dot ripple" data-tone="ok"/gu)).toHaveLength(1);
    });

    test.each([
        ['waiting', { kind: 'waiting' }],
        ['unread', { kind: 'unread', said: 'needs.list timed out' }],
    ] as const)(
        'needs %s while the engine runs are unmeasured: a dash on the badge, no count on the name, the ghost breathing',
        async (_, needs) => {
            // Given - the engine running, its needs not read
            const waiting: Read<never> = { kind: 'waiting' };
            const engine = told({ state: 'running', version: '1.0.0-beta.5' } as const);

            // When - the shell forms its frame and draws its sidebar
            const view = shellOf(
                {
                    devices: waiting,
                    engine,
                    extensions: waiting,
                    health: waiting,
                    library: waiting,
                    needs,
                    operations: waiting,
                },
                0,
            );
            const result = await component.render(
                <Sidebar
                    note={null}
                    open={() => undefined}
                    route={{ page: 'overview', query: {} }}
                    soon={() => undefined}
                    view={view}
                />,
            );

            // Then - the ghost breathes, never sleeps, the badge says a dash, and nothing claims a count of needs
            expect({ engine: view.engine, now: view.now }).toStrictEqual({
                engine: { pose: 'breath', said: 'Reading machines' },
                now: null,
            });
            expect(result.html.text).toContain('ghost breath');
            expect(result.html.text).not.toContain('ghost sleep');
            expect(result.html.text).toMatch(
                /<span aria-label="Needs not read yet" class="nb unread">—<\/span>/u,
            );
            expect(result.html.text).not.toMatch(/needs? you/u);
        },
    );

    test('the top bar names a renamed machine by its new name', () => {
        // Given - a machine renamed since it was made, and a start of it, known by its id
        const readings = heardOf(fixture('calm'));
        const devices = valued(readings.devices).map((device) => ({
            ...device,
            machines: (servedOf(device.machines) ?? []).map((one) =>
                one.id === 'domekitchen-linux' ? { ...one, name: 'Kitchen' } : one,
            ),
        }));
        const started = operationOf({
            by: 'window',
            call: 'machines.start',
            cancellable: false,
            id: 'one',
            label: 'Starting domekitchen-linux',
            started: 0,
            state: 'running',
            steps: [],
            target: { kind: 'machine', name: 'domekitchen-linux' },
        });
        const view = shellOf(
            { ...readings, devices: told(devices), operations: told([started]) },
            0,
        );

        // Then - its name is said, and what it is on is still its id
        expect(view.running).toStrictEqual([
            { label: 'Starting Kitchen', target: 'domekitchen-linux' },
        ]);
    });

    test('the engine can answer before the fleet', () => {
        // Given - a process that has started before the first machine list
        const readings = heardOf(fixture('calm'));
        const view = shellOf({ ...readings, devices: { kind: 'waiting' } }, 0);
        // Then - neither a ready announcement nor a sleeping ghost
        expect([view.engine.said, view.engine.pose]).toStrictEqual(['Reading machines', 'breath']);
    });

    test('the top bar says an act a row says, before the engine lists it', () => {
        // Given - a machine whose apply was just pressed in this window, and no operation listed
        const readings = heardOf(fixture('calm'));
        const devices = valued(readings.devices).map((device) => ({
            ...device,
            machines: (servedOf(device.machines) ?? []).map((one) =>
                one.id === 'domekitchen-linux'
                    ? { ...one, doing: 'Applying…', name: 'Kitchen' }
                    : one,
            ),
        }));

        // Then - the bar says it, as the row does
        expect(
            shellOf({ ...readings, devices: told(devices), operations: told([]) }, 0).running,
        ).toStrictEqual([{ label: 'Kitchen · Applying…', target: 'domekitchen-linux' }]);
    });
});
