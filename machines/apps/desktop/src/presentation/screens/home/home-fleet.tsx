import type {
    ActivityReport,
    MachinesMacView,
    MachinesRollUp,
    MachinesRoom,
} from '@jterrazz/station-api';

import { keyTyped } from '../../../domain/machines/machines';
import { useWatch } from '../../dependencies/dependencies';
import { useActivities } from '../../features/activity/reading';
import type { Heard } from '../../features/activity/reading';
import { useIdentityOf } from '../../kit/identity';
import { machineRoute } from '../../navigation/route';
import type { Route } from '../../navigation/route';
import { Button, FleetBoard } from '../../ui/index';
import { fleetOf } from './fleet-of';

type Go = (to: Route) => void;

type Listed = { rooms: readonly MachinesRoom[]; standing: MachinesRollUp | undefined };

function useListed(): Listed {
    const listing = useWatch('machines.list', {});
    return listing.kind === 'read'
        ? { rooms: listing.out.Rooms ?? [], standing: listing.out.All.Standing }
        : { rooms: [], standing: undefined };
}

function reportsOf(heard: ReadonlyMap<string, Heard>): ReadonlyMap<string, ActivityReport> {
    return new Map(
        [...heard].flatMap(([mac, one]) =>
            one.kind === 'read' && one.out.silent !== true ? [[mac, one.out] as const] : [],
        ),
    );
}

type HomeFleetProps = {
    macs: readonly MachinesMacView[];
    go: Go;
    onAddMac?: (() => void) | undefined;
};

export function HomeFleet({ macs, go, onAddMac }: HomeFleetProps) {
    const { rooms, standing } = useListed();
    const identityOf = useIdentityOf();
    const { readers, shown } = useActivities(macs, '1h');
    const fleet = fleetOf({ identityOf, macs, reports: reportsOf(shown), rooms, standing });
    const open = (key: string) => {
        go(machineRoute(keyTyped(key)));
    };
    return (
        <>
            {readers}
            <FleetBoard
                {...fleet}
                foot={
                    onAddMac === undefined ? undefined : (
                        <Button onClick={onAddMac} variant="link">
                            Add a Mac
                        </Button>
                    )
                }
                onOpen={open}
                onOpenMac={open}
            />
        </>
    );
}
