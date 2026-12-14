import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Follow, Read } from '../../../../../../application/fleet/read.ts';
import { fixtureFleet } from '../../../../../outbound/fixture/fleet.ts';
import type { Variant } from '../../../../../outbound/fixture/world.ts';
import type { Joined } from '../seen.ts';

// value: the instant the measure draws at; the fixture reads its checks two minutes before it.
export const NOW = Date.parse('2026-12-13T10:00:00Z');

export function fixture(variant: Variant = 'drawn'): Fleet {
    return fixtureFleet({
        timer: { after: () => () => undefined, now: () => new Date(NOW) },
        variant,
    });
}

export function heardOnce<T>(follow: Follow<T>): Read<T> {
    let got: Read<T> = { kind: 'waiting' };
    const stop = follow((read) => {
        got = read;
    });
    stop();
    return got;
}

function valueOf<T>(read: Read<T>, none: T): T {
    return read.kind === 'read' ? read.value : none;
}

export function joinedOf(machine: string, fleet: Fleet = fixture()): Joined {
    return {
        chosen: {},
        devices: valueOf(heardOnce(fleet.devices), []),
        extensions: valueOf(heardOnce(fleet.extensions), []),
        library: valueOf(heardOnce(fleet.library), []),
        machine,
        machinefile: heardOnce(fleet.machinefile(machine)),
        needs: valueOf(heardOnce(fleet.needs), []),
        now: NOW,
    };
}
