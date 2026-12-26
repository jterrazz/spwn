import {
    clock,
    heard,
    holding,
    last,
    line,
    valueOf,
} from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { engineFleet } from '../../../../outbound/engine/fleet/fleet.ts';

// value: a Mac with no paired device and a Library of an image, a Machinefile and a plugin.
export function alone() {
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
    engine.of('machines.list')[0]?.tell(line({ answer: { machines: [mac] } }));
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
