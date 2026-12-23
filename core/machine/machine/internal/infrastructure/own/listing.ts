import type { Guest } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Machine } from '../../domain/machine.ts';
import { building, systemOf, unread } from './record.ts';
import type { Record } from './record.ts';

// value: a machine whose make wrote its record and never its guest: a make that runs, or one cut before its guest
// (JUDGEMENT-2026-12-05 section 1.4); the operations say which.
export function notMade(one: Record): Machine {
    return {
        ...builds(one),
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
export function seen(guest: Guest, one: Record): Machine {
    return {
        ...builds(one),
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
    const unmade = records
        .map((row) => row.document)
        .filter((one) => one.system === unread && !there.has(one.id))
        .map((one) => notMade(one));
    const fleet = guests.flatMap((guest) => {
        const one = made.get(guest.name);
        return one === undefined ? [] : [seen(guest, one)];
    });
    return unmade.length === 0
        ? fleet
        : [...fleet, ...unmade].toSorted((one, other) => (one.id < other.id ? -1 : 1));
}
