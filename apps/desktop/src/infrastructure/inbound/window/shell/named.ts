import type { Device } from '../../../../application/fleet/model.ts';
import { seatName } from '../../../../application/fleet/viewed.ts';
import { usePage, useRead } from './context.tsx';

const NONE: readonly Device[] = [];

// value: the name of a machine or a device from its id, for a place that holds no view: the id until the list is read.
export function useNamed(): (id: string) => string {
    const { fleet } = usePage();
    const read = useRead(fleet.devices);
    const devices = read.kind === 'read' ? read.value : NONE;
    return (id) => seatName({ devices }, id);
}
