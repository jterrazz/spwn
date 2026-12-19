import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Follow } from '../../../../../../application/fleet/read.ts';
import { fixtureFleet } from '../../../../../outbound/fixture/fleet.ts';
import type { Variant } from '../../../../../outbound/fixture/world.ts';
import type { TabModule } from '../../../shell/modules.ts';

// value: the instant the fixture and the measure are drawn at.
export const NOW = Date.parse('2026-12-13T10:00:00Z');

export function fleetOf(variant: Variant = 'drawn'): Fleet {
    return fixtureFleet({
        timer: { after: () => () => undefined, now: () => new Date(NOW) },
        variant,
    });
}

// value: the value a read answers at once, which the fixture always does.
export function once<T>(follow: Follow<T>): T {
    let got: T | undefined;
    const stop = follow((read) => {
        if (read.kind === 'read') {
            got = read.value;
        }
    });
    stop();
    if (got === undefined) {
        throw new Error('the fixture answers every read at once');
    }
    return got;
}

function Body({ machine }: { readonly machine: string }) {
    return <p>{`the tab of ${machine}`}</p>;
}

// value: the tabs later lots register, as stand-ins: the Machinefile and a device's Machines, then each extension the
// value: demo lists, so that the bar can be proved before those lots land.
export const STAND_INS: readonly TabModule[] = [
    { applies: () => true, id: 'machinefile', kind: 'core', Tab: Body },
    { applies: (one) => one.device, id: 'machines', kind: 'core', Tab: Body },
    ...['passwords', 'accounts', 'usage', 'storage', 'network', 'servers'].map((id): TabModule => ({
        applies: () => true,
        id,
        kind: 'extension',
        Tab: Body,
    })),
    ...['awake', 'virtual'].map((id): TabModule => ({
        applies: (one) => one.device,
        id,
        kind: 'extension',
        Tab: Body,
    })),
];
