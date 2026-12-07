import type { Neighbour } from '../../domain/fresh.ts';

// value: a hardware address as six numbers, so one written with the zeros its octets lead with, as `tart` writes it,
// is the one `arp` writes without them; anything else is none.
export function octets(written: string): string {
    const parts = written.trim().toLowerCase().split(':');
    if (parts.length !== 6 || !parts.every((part) => /^[0-9a-f]{1,2}$/u.test(part))) {
        return '';
    }
    return parts.map((part) => Number.parseInt(part, 16).toString(16)).join(':');
}

// value: a time left as `arp -l` writes it, `1h2m3s`, `18m3s` or `45s`, in seconds; `expired`, `(none)` or anything
// else is none.
function seconds(written: string): number {
    const match = /^(?:(?<hours>\d+)h)?(?:(?<minutes>\d+)m)?(?:(?<rest>\d+)s)?$/u.exec(written);
    if (match === null || written === '') {
        return 0;
    }
    const { hours = '0', minutes = '0', rest = '0' } = match.groups ?? {};
    return Number(hours) * 3600 + Number(minutes) * 60 + Number(rest);
}

// invariant: the entries of a table `arp -anl` printed whose hardware address is the one given, each at its address
// with the longer of its two times left; the header, an entry still incomplete and every other address are left out.
export function neighboursOf(table: string, hardware: string): readonly Neighbour[] {
    const own = octets(hardware);
    if (own === '') {
        return [];
    }
    return table
        .split('\n')
        .map((line) => line.trim().split(/\s+/u))
        .filter(([, linked = '']) => octets(linked) === own)
        .map(([address = '', , outgoing = '', incoming = '']) => ({
            address,
            expires: Math.max(seconds(outgoing), seconds(incoming)),
        }));
}
