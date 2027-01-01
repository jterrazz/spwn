import type { Guest } from '../../../hypervisor/contract/hypervisor.ts';
import { folded } from './name.ts';

// value: the system of a machine whose claim is written before its system is read.
export const unread = 'unread';

// value: the facts a create leaves about the machine and its guest, before any storage formatting.
export type Claim = {
    readonly id: string;
    readonly name: string;
    readonly image: string;
    readonly system: string;
    readonly made: string;
    readonly by?: string;
    readonly by_name?: string;
    readonly guest?: string;
    readonly completed?: string;
    readonly ephemeral?: boolean;
    readonly operation?: string;
};

export type Creation = Pick<Claim, 'completed' | 'guest' | 'id' | 'made'>;

// invariant: a build guest names its base by digest. An image name holds no @.
export function building(one: Pick<Claim, 'image'>): boolean {
    return one.image.includes('@');
}

// invariant: the vault excludes build guests and every throwaway. Cleanup may consider only a finished throwaway.
export function throwaway(one: Claim): boolean {
    return (
        one.ephemeral === true &&
        !building(one) &&
        one.system !== unread &&
        (one.operation ?? '') === ''
    );
}

function entryOf(one: Claim) {
    return {
        guest: one.guest ?? '',
        completed: one.completed ?? '',
        id: one.id,
        name: one.name,
        made: one.made,
        image: one.image,
        system: one.system,
        bench: building(one) || one.ephemeral === true,
        // invariant: no clock and no cleanup takes a machine another machine made: its maker or the owner deletes it.
        ephemeral: throwaway(one) && (one.by ?? '') === '',
    };
}

export type InventoryEntry = ReturnType<typeof entryOf>;

// invariant: no lookup by name can point at the id or folded name of another creation.
export function inventoryOf(claims: readonly Claim[]): InventoryEntry[] {
    const names = new Set<string>();
    for (const one of claims) {
        const name = folded(one.name);
        if (!name || names.has(name) || names.has(one.id)) {
            throw new Error('The machine inventory is ambiguous.');
        }
        names.add(name);
        names.add(one.id);
    }
    return claims.map(entryOf);
}

// invariant: no record can change on the strength of a partial or ambiguous guest list.
export function guestsById(guests: readonly Guest[]): ReadonlyMap<string, Guest> {
    const unique = new Map<string, Guest>();
    for (const guest of guests) {
        const name = folded(guest.name);
        if (!name || unique.has(name) || typeof guest.running !== 'boolean') {
            throw new Error('The local guest inventory is ambiguous.');
        }
        unique.set(name, guest);
    }
    return unique;
}
