import { useMemo } from 'react';

import type { Device, ThisDevice } from '../../../../application/fleet/model.ts';
import { usePage, useRead } from '../shell/context.tsx';
import { latest, observed } from './activity.ts';

export function useActivity(id: string) {
    const { fleet, clock } = usePage();
    const cpu = useRead(useMemo(() => fleet.usage(id, 'cpu', '1h'), [fleet, id]));
    const memory = useRead(useMemo(() => fleet.usage(id, 'memory', '1h'), [fleet, id]));
    const now = clock();
    const used = observed(memory, now);
    const amount = latest(used);
    return {
        cpu: observed(cpu, now),
        memory: used,
        free: used && amount !== undefined && amount <= used.max ? used.max - amount : undefined,
    };
}

export function identified(device: Device, info: ThisDevice | undefined): Device {
    if (!device.local || !info) {
        return device;
    }
    const seconds = info.uptimeSeconds;
    return {
        ...device,
        model: info.chip ?? device.model,
        cpus: info.cores ?? device.cpus,
        memory: info.memoryBytes === undefined ? device.memory : info.memoryBytes / 1024 ** 3,
        up:
            seconds === undefined
                ? device.up
                : seconds < 3600
                  ? `${String(Math.floor(seconds / 60))} min`
                  : `${String(Math.floor(seconds / 3600))} h`,
    };
}
