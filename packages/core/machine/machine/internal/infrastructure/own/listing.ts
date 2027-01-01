import type { Guest } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Machine } from '../../domain/machine.ts';
import { creationsOf, makerOf } from './made.ts';
import { building, systemOf, unread } from './record.ts';
import type { Record } from './record.ts';

// value: a machine whose make wrote its record and never its guest: a make that runs, or one cut before its guest; the
// operations say which.
export function notMade(one: Record, there: ReadonlySet<string>): Machine {
    return {
        ...builds(one),
        ...makerOf(one, there),
        ephemeral: one.ephemeral === true,
        id: one.id,
        name: one.name,
        state: 'not-made',
    };
}

function builds(one: Record): { readonly build?: true } {
    return building(one) ? { build: true } : {};
}

// value: a guest of the hypervisor as the fleet lists it, by the record that says Spwn made it: its disk, its state, its
// system, and whether it is a throwaway.
function seen(guest: Guest, one: Record, there: ReadonlySet<string>): Machine {
    return {
        ...builds(one),
        ...makerOf(one, there),
        disk: guest.disk,
        ephemeral: one.ephemeral === true,
        id: guest.name,
        name: one.name,
        state: guest.running ? 'running' : 'stopped',
        system: systemOf(one),
    };
}

export function listed(
    guests: readonly Guest[],
    records: readonly { readonly key: string; readonly document: Record }[],
): readonly Machine[] {
    const made = new Map<string, Record>(records.map(({ document: one, key }) => [key, one]));
    const there = new Set(guests.map((guest) => guest.name));
    const creations = creationsOf(records);
    const unmade = records
        .map((row) => row.document)
        .filter((one) => one.system === unread && !there.has(one.id))
        .map((one) => notMade(one, creations));
    const fleet = guests.flatMap((guest) => {
        const one = made.get(guest.name);
        return one === undefined ? [] : [seen(guest, one, creations)];
    });
    return unmade.length === 0
        ? fleet
        : [...fleet, ...unmade].toSorted((one, other) => (one.id < other.id ? -1 : 1));
}
