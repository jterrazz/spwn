import type { Device, System } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';

// value: one place an extension may hold a value: a device, or a machine of a device.
export type Spot = {
    readonly device: string;
    readonly id: string;
    readonly isDevice: boolean;
    readonly name: string;
    readonly system?: System | undefined;
};

export function spotsOf(devices: readonly Device[]): readonly Spot[] {
    return devices.flatMap((device) => [
        { device: device.id, id: device.id, isDevice: true, name: device.name },
        ...(servedOf(device.machines) ?? []).map((machine) => ({
            device: device.id,
            id: machine.id,
            isDevice: false,
            name: machine.name,
            system: servedOf(machine.system),
        })),
    ]);
}

export function spotOf(devices: readonly Device[], id: string): Spot | undefined {
    return spotsOf(devices).find((one) => one.id === id);
}
