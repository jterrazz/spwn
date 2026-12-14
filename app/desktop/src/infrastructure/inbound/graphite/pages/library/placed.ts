import type {
    Device,
    LibraryEntry,
    Machine,
    Operation,
} from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { freeMemory } from '../../../../../application/fleet/rules.ts';
import { gb, NB } from '../../../../../application/fleet/said.ts';
import { LIFE, systemName } from './declared.ts';
import type { Kind } from './declared.ts';

// value: what a Machinefile asks of a machine in one line: its memory, its disk, its system, its life when not kept.
export function specOf(entry: LibraryEntry, kind: Kind): string | undefined {
    if (kind === 'device') {
        return 'any computer running macOS';
    }
    const [memory, disk, system, life] = [
        servedOf(entry.memory),
        servedOf(entry.disk),
        servedOf(entry.system),
        servedOf(entry.life),
    ];
    if (memory === undefined || disk === undefined || system === undefined) {
        return undefined;
    }
    const lasts =
        life !== undefined && life !== 'kept'
            ? `${NB}· ${(LIFE[life] ?? life).split(' · ')[0] ?? life}`
            : '';
    return `${gb(memory)} memory${NB}· ${gb(disk)} disk${NB}· ${systemName(system)}${lasts}`;
}

// value: where a Machinefile would be spawned: nowhere asked for a device's own; the device with the most room among
// value: those that answer and have room; or the memory it needs and the most any device has free.
export type Fit =
    | { readonly kind: 'device' }
    | { readonly kind: 'fits'; readonly on: Device }
    | { readonly kind: 'needs'; readonly said: string }
    | { readonly kind: 'unmeasured' };

export function fitOf(
    entry: LibraryEntry,
    devices: readonly Device[],
    operations: readonly Operation[],
    kind: Kind,
): Fit {
    if (kind === 'device') {
        return { kind: 'device' };
    }
    const memory = servedOf(entry.memory);
    const answering = devices.filter((device) => servedOf(device.reach) === 'ok');
    const measured = answering.map((device) => [device, freeMemory(device, operations)] as const);
    if (
        memory === undefined ||
        measured.length === 0 ||
        measured.some(([, room]) => room === undefined)
    ) {
        return { kind: 'unmeasured' };
    }
    const frees = measured.map(([device, room]) => [device, room ?? 0] as const);
    const best = frees.filter(([, room]) => room >= memory).toSorted((a, b) => b[1] - a[1])[0];
    if (best !== undefined) {
        return { kind: 'fits', on: best[0] };
    }
    const most = Math.max(0, ...frees.map(([, room]) => room));
    return { kind: 'needs', said: `Needs ${gb(memory)}, ${gb(most)} free` };
}

// value: one machine or device that follows a Machinefile, with the device it runs on.
export type Follower = { readonly device: Device; readonly machine?: Machine };

// invariant: the devices that follow a Machinefile come first, then the machines, each in the order the fleet reads them.
export function followersOf(id: string, devices: readonly Device[]): readonly Follower[] {
    const own = devices
        .filter((device) => servedOf(device.machinefile) === id)
        .map((device) => ({ device }));
    const machines = devices.flatMap((device) =>
        (servedOf(device.machines) ?? [])
            .filter((machine) => servedOf(machine.machinefile) === id)
            .map((machine) => ({ device, machine })),
    );
    return [...own, ...machines];
}

// value: a Machinefile is a device's own when a device follows it.
export const kindOf = (id: string, devices: readonly Device[]): Kind =>
    devices.some((device) => servedOf(device.machinefile) === id) ? 'device' : 'machine';
