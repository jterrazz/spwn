// value: an entry of the Mac's table of neighbours for a guest's own hardware address: the address it answers at, and
// the seconds the entry has left before it expires, zero for one expired or one the system never expires.
export type Neighbour = { readonly address: string; readonly expires: number };

// value: a boot onto the network as the engine made it: when the table of neighbours was read just before it, in
// milliseconds of the clock, the entries of the guest's own hardware address that table held, the first address newer
// than the boot once one was seen (empty before), and the interface it is bridged onto.
export type Boot = {
    readonly at: number;
    readonly atBoot: readonly Neighbour[];
    readonly kept: string;
    readonly onto: string;
};

// value: the seconds a time left is read to, so an entry read twice in the same second is never taken for one
// answered again.
const slack = 1;

// invariant: an address of 169.254/16 is one a guest gave itself when no server leased it one, never a lease.
function linkLocal(address: string): boolean {
    return address.startsWith('169.254.');
}

// invariant: a guest booted onto the network is at an address newer than its boot only where the table read after
// the boot holds an entry alive for it that the table read at the boot did not hold alive: no entry of that address
// stood, or the one that stood was expired, or its time left grew past what the one that stood had left less the
// seconds since, which only an answer of the guest after the boot gives. An entry that stood alive and only aged, or
// one expired, is the guest of an earlier boot, never this one. Of the entries newer than the boot, the one with the
// most time left is the address.
export function fresh(
    atBoot: readonly Neighbour[],
    now: readonly Neighbour[],
    since: number,
): string {
    const answered = now
        .filter((entry) => entry.expires > 0)
        .filter((entry) => {
            const stood = atBoot.find((one) => one.address === entry.address);
            return (
                stood === undefined ||
                stood.expires <= 0 ||
                entry.expires > stood.expires - since + slack
            );
        })
        .toSorted((one, other) => other.expires - one.expires);
    return answered[0]?.address ?? '';
}

// value: an entry of the table that holds the address alive.
export function alive(now: readonly Neighbour[], address: string): boolean {
    return now.some((entry) => entry.address === address && entry.expires > 0);
}

// invariant: a lease wins over a self-assigned address even when that address has more time left.
export function leaseAfter(boot: Boot, table: readonly Neighbour[], at: number) {
    const since = (at - boot.at) / 1000;
    const address = fresh(
        boot.atBoot,
        table.filter((entry) => !linkLocal(entry.address)),
        since,
    );
    if (address !== '') {
        return { kind: 'leased', address } as const;
    }
    const local = fresh(
        boot.atBoot,
        table.filter((entry) => linkLocal(entry.address)),
        since,
    );
    return local === ''
        ? ({ kind: 'waiting', address: '' } as const)
        : ({ kind: 'self-assigned', address: local } as const);
}
