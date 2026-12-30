import { button, component, focused, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { actOf } from '../../../../../../application/fleet/acts.ts';
import {
    changed,
    FLEET,
    heard,
    last,
    line,
    valueOf,
} from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { told } from '../../../../../outbound/engine/fleet/__tests__/told.ts';
import { aroundIn, fleetOf } from '../../../overlays/__tests__/world.ts';
import { foundIn } from '../../../overlays/found.ts';
import { menuOf } from '../../../overlays/items.ts';
import { flat, hosted } from '../../journal/__tests__/hosted.tsx';
import { seatOf } from '../../machine/machine.ts';
import { matrixOf } from '../../overview/matrix.ts';
import { module } from '../page.tsx';

async function collision() {
    const { engine, fleet } = told();
    const reads = heard(fleet.devices);
    await changed(engine, 'machines.list', {
        answer: { machines: [FLEET.machines[0], { id: 'dev', name: 'dev', state: 'running' }] },
    });
    engine
        .of('devices.list')
        .at(-1)
        ?.tell(line({ answer: { devices: [{ name: 'lab' }], linked: [{ name: 'dev' }] } }));
    return valueOf(last(reads));
}

async function opened() {
    // Given - a linked device and a guest share the name dev
    const devices = await collision();
    const fleet: ReturnType<typeof fleetOf> = {
        ...fleetOf(),
        devices: (read) => {
            read({ kind: 'read', at: 1, kept: false, value: devices });
            return () => undefined;
        },
    };

    // When - open dev from the Devices table
    await component.render(hosted(module, '#/devices', { fleet }), async (visitor) => {
        await visitor.see(heading('Devices'));
        document.querySelector<HTMLButtonElement>('tr.go button[title="dev"]')?.click();
    });

    // Then - the URL encodes the linked device and the guest still resolves separately
    expect(globalThis.location.hash).toBe('#/machine/linked%3Adev/overview');
    expect(seatOf(devices, 'linked:dev')).toMatchObject({
        kind: 'device',
        device: { name: 'dev', linked: true },
    });
    expect(seatOf(devices, 'dev')?.kind).toBe('machine');
    expect(devices.map((one) => one.id)).toStrictEqual(['this-mac', 'paired:lab', 'linked:dev']);
}

async function actions() {
    // Given - the device dev has a route distinct from the guest with the same name
    const devices = await collision();
    const fleet = fleetOf();
    const view = { ...aroundIn(fleet).view, devices };

    // Then - navigation uses separate ids while unlinking requires the actual device name
    expect(
        foundIn(view, [], 'dev')
            .filter((row) => row.label === 'dev')
            .map((row) => row.doing),
    ).toStrictEqual([
        { kind: 'go', route: 'machine/linked:dev/overview' },
        { kind: 'go', route: 'machine/dev/overview' },
    ]);
    const menu = menuOf(view, 'linked:dev');
    expect(menu.map((item) => item.label)).toStrictEqual([
        'Try again',
        'Its history',
        'Unlink this device…',
    ]);
    const acts = [...menu, ...foundIn(view, [], 'unlink dev')].flatMap(({ doing }) =>
        doing.kind === 'act' ? [actOf(doing.call, view, () => true)] : [],
    );
    expect(
        acts.map((act) => [act.call.name, act.call.inputs, act.target, act.blocked, act.typed]),
    ).toStrictEqual([
        ['devices.reach', { device: 'dev' }, 'linked:dev', false, undefined],
        ['devices.forget', { device: 'dev' }, 'linked:dev', false, 'dev'],
        ['devices.forget', { device: 'dev' }, 'linked:dev', false, 'dev'],
    ]);
    expect(acts[1]?.body).toBe('This Mac forgets dev. SSH stays as it is.');
    expect(acts[2]?.command).toStrictEqual({ line: 'spwn-next devices forget dev --confirm dev' });
}

async function health() {
    // Given - a disk check failed on the guest whose name also belongs to a remote device
    const check = {
        area: 'disk',
        at: 1,
        check: 'space',
        fix: { verb: 'free' },
        have: '1',
        id: 'disk',
        name: 'disk',
        state: 'fail' as const,
        want: '2',
    };
    const matrix = matrixOf(
        await collision(),
        [{ device: 'this-mac', machine: 'dev', machinefile: 'base', checks: [check] }],
        [],
    );

    // Then - only the guest cell reports the failure and the remote cells stay empty
    expect(matrix.rows[0]?.cells).toStrictEqual(['empty', 'fail', 'empty', 'empty']);
}

describe('page', () => {
    test('opens the linked dev row separately from its namesake guest', opened);

    test('targets the route in the menu and palette and approves its engine name', actions);

    test('the health matrix leaves the remote columns empty for the guest reading', health);

    test('lists each device with its state, hardware, machines, free memory and engine version', async () => {
        // Given - the Devices page of the demo
        const result = await component.render(hosted(module, '#/devices'), async (visitor) => {
            await visitor.see(focused(heading('Devices')));
        });

        // Then - three computers, the local one says Local, the far one Remote, the lost one Away and since when
        const text = flat(result.content.text);
        expect(text).toContain('3 computers listed');
        expect(text).toContain('Mac mini Local M4 Pro · 14 cores · 64 GB');
        expect(text).toContain('Mac mini (old) Away since Dec 10 M2 · 8 cores · 16 GB');
        expect(text.match(/1\.0\.0-beta\.\d(?<late> · different version)?/gu)).toStrictEqual([
            '1.0.0-beta.5',
            '1.0.0-beta.5',
            '1.0.0-beta.3 · different version',
        ]);
    });

    test('a device that does not answer has no free memory: a dash, never a zero', async () => {
        // Given - the demo's fleet
        const result = await component.render(hosted(module, '#/devices'), async (visitor) => {
            await visitor.see(heading('Devices'));
        });

        // Then - the old Mac mini's row ends in a dash on its memory
        expect(result.html.text).toContain('<span class="none">—</span>');
    });

    test('a row opens its device, which is a machine of the window', async () => {
        // Given - the Devices page
        await component.render(hosted(module, '#/devices'), async (visitor) => {
            await visitor.see(heading('Devices'));
            await visitor.click(button('Mac mini'));
        });

        // Then - the window moved to the device's Overview
        expect(globalThis.location.hash).toBe('#/machine/mac-mini/overview');
    });

    test('add a device opens the name sheet before anything runs', async () => {
        // Given - the Devices page in a shell whose ask only says
        const result = await component.render(hosted(module, '#/devices'), async (visitor) => {
            await visitor.click(button('Add a device…'));
            await visitor.see(button('Continue →'));
        });

        // Then - nothing ran: the act was announced and answered as cancelled
        expect(result.content.text).toContain('device-target');
        expect(result.errors.text).toBe('');
    });

    test('on the engine source the fields no call serves are dashes, and the machines of a device too', async () => {
        // Given - the unserved fleet
        const result = await component.render(
            hosted(module, '#/devices', { variant: 'unserved' }),
            async (visitor) => {
                await visitor.see(heading('Devices'));
            },
        );

        // Then - no model of the demo is drawn
        expect(result.content.text).not.toContain('M4 Pro');
        expect(result.content.text.match(/Paired device/gu) ?? []).toHaveLength(2);
        expect(result.html.text).toContain('class="none"');
    });

    test('shows the measured capacity of a single device', async () => {
        // Given - the only device is the measuring Mac
        const result = await component.render(
            hosted(module, '#/devices', { variant: 'real' }),
            async (visitor) => {
                await visitor.see(heading('Devices'));
            },
        );
        // Then - memory usage and disk space are labelled
        expect(flat(result.content.text)).toContain('Memory in use');
        expect(flat(result.content.text)).toContain('Disk in use');
    });
});
