import type { Device } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { IconName } from '../../parts/icons.tsx';
import { machineIcon } from '../../parts/machine-icon.ts';
import { usePage, useRead } from '../../shell/context.tsx';

/** The icon of each machine of the fleet, by its id: the one the sidebar draws. */
export function useMachineIcons(devices: readonly Device[]): ReadonlyMap<string, IconName> {
    const library = useRead(usePage().fleet.library);
    const entries = library.kind === 'read' ? library.value : [];
    return new Map(
        devices
            .flatMap((device) => servedOf(device.machines) ?? [])
            .map((machine) => [machine.id, machineIcon(machine, entries)]),
    );
}
