import type { Fleet } from '../../../src/application/fleet/gateway.ts';
import type { Device, Machine, Series } from '../../../src/application/fleet/model.ts';
import type { Follow, Served } from '../../../src/application/fleet/read.ts';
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

function devicesOf(devices: Follow<readonly Device[]>): Follow<readonly Device[]> {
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

// invariant: a copy reads as the machine it copies, its memory brought to the one gigabyte it holds: a fixture that
// invariant: knows no such machine would answer zero, which no engine does.
function usageOf(usage: Fleet['usage']): Fleet['usage'] {
    return (machine, metric, span) => {
        const model = machine.replace(/-\d\d$/u, '');
        const read = usage(model, metric, span);
        return model === machine || metric === 'cpu'
            ? read
            : (heard) =>
                  read((told) => {
                      heard(told.kind === 'read' ? { ...told, value: scaled(told.value) } : told);
                  });
    };
}

function scaled(read: Served<Series>): Served<Series> {
    const series = servedOf(read);
    if (series === undefined || series.max === 0) {
        return read;
    }
    const { bars, max, sample } = series;
    const value = sample?.value;
    return {
        ...series,
        bars: bars.map((bar) => bar / max),
        max: 1,
        ...(sample === undefined || value === undefined
            ? {}
            : { sample: { ...sample, value: value / max } }),
    };
}

/** A fleet with twenty machines: its first device holds copies of its own machines until there are as many. */
export function crowded(fleet: Fleet): Fleet {
    return { ...fleet, devices: devicesOf(fleet.devices), usage: usageOf(fleet.usage) };
}
