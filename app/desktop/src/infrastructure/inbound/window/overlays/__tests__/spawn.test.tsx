import { button, component, enabled } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import {
    clock,
    heard,
    holding,
    last,
    line,
    valueOf,
} from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { engineFleet } from '../../../../outbound/engine/fleet/fleet.ts';
import { foundIn } from '../found.ts';
import { spawnOf } from '../held.ts';
import { SpawnSheet } from '../spawn.tsx';
import { spawnable, spawnCall } from '../spawning.ts';

function alone() {
    const engine = holding();
    const fleet = engineFleet({ timer: clock(), transport: engine.transport });
    const devices = heard(fleet.devices);
    const library = heard(fleet.library);
    const mac = {
        id: 'This Mac',
        kind: 'this-mac',
        name: 'This Mac',
        state: 'running',
        title: 'Mac mini',
    };
    engine.of('machines.watch')[0]?.tell(line({ each: { machines: [mac] } }));
    engine.of('devices.list')[0]?.tell(line({ answer: { devices: [] } }));
    const kinds = [
        { files: [{ name: '@spwn/ubuntu-24.04', summary: 'Ubuntu' }], kind: 'image' },
        { files: [{ name: '@spwn/web', summary: 'Web' }], kind: 'machinefile' },
        { files: [{ name: '@spwn/git', summary: 'Git' }], kind: 'plugin' },
    ];
    engine.of('library.list')[0]?.tell(line({ answer: { sources: [{ kinds, source: 'spwn' }] } }));
    const view = {
        devices: valueOf(last(devices)),
        library: valueOf(last(library)),
        now: 0,
        operations: [],
    };
    return { engine, fleet, view };
}

const idle = (): void => undefined;

async function submit(id: string, input: Readonly<Record<string, string>>): Promise<void> {
    const { engine, fleet, view } = alone();
    const spawn = spawnOf({ view }, { machinefile: id });
    expect(spawn.device).toBe('This Mac');
    const entry = spawnable(view).find((one) => one.id === id);
    if (!entry) {
        throw new Error(id);
    }
    const call = spawnCall(view, entry, spawn, fleet.source);
    const remote = { ...call, inputs: { ...call.inputs, on: 'other-mac' } };
    expect(fleet.built(remote.name, remote)).toBe(false);
    const go = (): void => {
        void fleet.run(call, { kind: 'yes' });
    };
    await component.render(
        <SpawnSheet
            built={fleet.built}
            change={idle}
            close={idle}
            copy={idle}
            go={go}
            source={fleet.source}
            spawn={spawn}
            view={view}
        />,
        async (visitor) => {
            const buttonOf = button('Spawn it', { exact: false });
            await visitor.see(enabled(buttonOf));
            await visitor.click(buttonOf);
        },
    );

    const create = engine.of('machines.create')[0];
    expect(create?.input).toStrictEqual(input);
    expect(create?.word).toStrictEqual({ confirmed: true });
    create?.tell(line({ answer: {} }));
}

function choices(): void {
    const { view } = alone();
    expect(spawnOf({ view })).toMatchObject({
        device: 'This Mac',
        machinefile: '@spwn/ubuntu-24.04',
    });
    expect(foundIn(view, [], 'spawn').map((one) => one.doing)).toStrictEqual([
        { kind: 'spawn', on: 'This Mac' },
        { kind: 'spawn', machinefile: '@spwn/ubuntu-24.04' },
        { kind: 'spawn', machinefile: '@spwn/web' },
    ]);
}

describe('spawn', () => {
    test.each([
        ['@spwn/ubuntu-24.04', { image: 'ubuntu-24.04', name: 'ubuntu-24-04-1' }],
        ['@spwn/web', { from: '@spwn/web', name: 'web-1' }],
    ] as const)('the Spawn it button carries %s with no paired devices', submit);

    test('the empty-state default and palette offer only creation sources', choices);
});
