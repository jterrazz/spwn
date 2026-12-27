import { useMemo } from 'react';

import type { Device, ThisDevice } from '../../../../application/fleet/model.ts';
import { isOlder } from '../../../../application/fleet/read.ts';
import type { Read } from '../../../../application/fleet/read.ts';
import { usePage, useRead } from '../shell/context.tsx';
import { historyOf, latest, observed, overloadNeeded, strainOf } from './activity.ts';
import { useNow } from './aged.ts';

export function useActivity(id: string) {
    const { fleet } = usePage();
    const cpu = useRead(useMemo(() => historyOf(fleet, { id, metric: 'cpu' }), [fleet, id]));
    const memory = useRead(useMemo(() => historyOf(fleet, { id, metric: 'memory' }), [fleet, id]));
    const needs = useRead(fleet.needs);
    const now = useNow();
    const load = observed(cpu, now);
    const used = observed(memory, now);
    const amount = latest(used);
    return {
        cpu: load,
        memory: used,
        older: isOlder(memory),
        waiting: { cpu: cpu.kind === 'waiting', memory: memory.kind === 'waiting' },
        strain: strainOf(load, needs.kind === 'read' && overloadNeeded(needs.value, id)),
        free: used && amount !== undefined && amount <= used.max ? used.max - amount : undefined,
    };
}

const HOUR = 3600;
const DAY = 24 * HOUR;

function lasted(seconds: number): string {
    if (seconds < HOUR) {
        return `${String(Math.floor(seconds / 60))} min`;
    }
    return seconds < DAY
        ? `${String(Math.floor(seconds / HOUR))} h`
        : `${String(Math.floor(seconds / DAY))} d`;
}

// invariant: this device is read once per page: how long it has been up grows from the instant it was read.
export function identified(device: Device, read: Read<ThisDevice>, now: number): Device {
    if (!device.local || read.kind !== 'read') {
        return device;
    }
    const info = read.value;
    const since = Math.max(0, now - read.at) / 1000;
    const seconds = info.uptimeSeconds === undefined ? undefined : info.uptimeSeconds + since;
    return {
        ...device,
        model: info.chip ?? device.model,
        cpus: info.cores ?? device.cpus,
        memory: info.memoryBytes === undefined ? device.memory : info.memoryBytes / 1024 ** 3,
        up: seconds === undefined ? device.up : lasted(seconds),
    };
}
