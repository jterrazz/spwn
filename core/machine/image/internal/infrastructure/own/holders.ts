import type { Pulled } from '../../../../hypervisor/contract/pulls.ts';
import type { Made } from '../../application/made.ts';

// value: the machines whose disk shares the blocks of an image fetched, by the names their records give, a guest no
// record names by its own: undefined when none does, and empty when nobody can say which.
export function holdersOf(
    { guests }: Pulled,
    made: readonly Made[] | undefined,
    without: readonly string[],
): readonly string[] | undefined {
    if (guests === undefined) {
        return [];
    }
    const holding = guests
        .filter((guest) => !without.includes(guest))
        .map((guest) => made?.find((one) => (one.id ?? one.name) === guest)?.name ?? guest);
    return holding.length === 0 ? undefined : holding.toSorted();
}
