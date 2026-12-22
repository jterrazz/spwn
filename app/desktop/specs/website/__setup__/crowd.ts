import type { Device, Machine } from '../../../src/application/fleet/model.ts';
import type { Follow } from '../../../src/application/fleet/read.ts';
import { servedOf } from '../../../src/application/fleet/read.ts';

// value: how many machines the crowded fleet holds in all.
const CROWD = 20;

function grown(device: Device, by: number): Device {
    const machines = servedOf(device.machines) ?? [];
    const copies = Array.from({ length: machines.length === 0 ? 0 : by }, (_, at): Machine[] => {
        const model = machines[at % machines.length];
        const id = `${model?.id ?? ''}-${String(at + 2).padStart(2, '0')}`;
        return model === undefined ? [] : [{ ...model, id, memory: 1, name: id }];
    });
    return { ...device, machines: [...machines, ...copies.flat()] };
}

/** The devices of a fleet with twenty machines: the first device holds copies of its own until there are as many. */
export function crowded(devices: Follow<readonly Device[]>): Follow<readonly Device[]> {
    return (heard) =>
        devices((read) => {
            if (read.kind !== 'read') {
                heard(read);
                return;
            }
            const held = read.value.flatMap((one) => servedOf(one.machines) ?? []).length;
            const value = read.value.map((one, at) => (at === 0 ? grown(one, CROWD - held) : one));
            heard({ ...read, value });
        });
}
