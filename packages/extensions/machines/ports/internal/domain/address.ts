// value: who reaches an address a port listens at, from the narrowest: the machine alone, its private network, or
// anything its network reaches.
export type Reach = 0 | 1 | 2;

export const onMachine: Reach = 0;
export const onTailnet: Reach = 1;
export const onNetwork: Reach = 2;

// value: an address read as `netip.ParseAddr` reads one: its bytes, four for IPv4 and sixteen for IPv6.
type Address = readonly number[];

const octet = /^(?:0|[1-9]\d{0,2})$/u;
const group = /^[\da-f]{1,4}$/iu;

// invariant: IPv4 is four decimal octets, none above 255 and none written with a leading zero.
function ipv4(text: string): Address | undefined {
    const parts = text.split('.');
    if (parts.length !== 4 || !parts.every((part) => octet.test(part))) {
        return undefined;
    }
    const bytes = parts.map(Number);
    return bytes.every((byte) => byte <= 255) ? bytes : undefined;
}

// value: the two groups of IPv6 an IPv4 written at its end stands for.
function tailOf(last: string): readonly number[] | undefined {
    const bytes = ipv4(last);
    if (bytes === undefined) {
        return undefined;
    }
    const [a = 0, b = 0, c = 0, d = 0] = bytes;
    return [a * 256 + b, c * 256 + d];
}

// value: the groups of one side of a `::`, none when a group is no hex of one to four digits.
function groupsOf(text: string): readonly number[] | undefined {
    if (text === '') {
        return [];
    }
    const parts = text.split(':');
    const last = parts.at(-1) ?? '';
    const tail = last.includes('.') ? tailOf(last) : [];
    const words = last.includes('.') ? parts.slice(0, -1) : parts;
    if (tail === undefined || !words.every((word) => group.test(word))) {
        return undefined;
    }
    return [...words.map((word) => Number.parseInt(word, 16)), ...tail];
}

// value: the text of an address with its zone, `%` and what follows, taken off; none for a zone that is empty.
function unzoned(written: string): string | undefined {
    const zone = written.indexOf('%');
    if (zone === -1) {
        return written;
    }
    return zone === written.length - 1 ? undefined : written.slice(0, zone);
}

// invariant: IPv6 is eight groups of one to four hex digits, a run of zero groups written `::` once at most, the last
// two groups written as IPv4 when they are, and a zone after `%` that is not empty.
function ipv6(written: string): Address | undefined {
    const halves = unzoned(written)?.split('::') ?? [];
    const [first = '', second = ''] = halves;
    const head = groupsOf(first);
    const tail = halves.length === 2 ? groupsOf(second) : [];
    if (halves.length === 0 || halves.length > 2 || head === undefined || tail === undefined) {
        return undefined;
    }
    const missing = 8 - head.length - tail.length;
    const fits = halves.length === 2 ? missing >= 1 : missing === 0;
    if (!fits) {
        return undefined;
    }
    const groups = [...head, ...Array.from({ length: missing }, () => 0), ...tail];
    return groups.flatMap((one) => [Math.floor(one / 256), one % 256]);
}

// value: the IPv4 an address of IPv6 holds when it maps one, `::ffff:a.b.c.d`, as `Unmap` gives it.
function unmapped(bytes: Address): Address {
    const mapped =
        bytes.length === 16 &&
        bytes.slice(0, 10).every((byte) => byte === 0) &&
        bytes[10] === 255 &&
        bytes[11] === 255;
    return mapped ? bytes.slice(12) : bytes;
}

function loopback(bytes: Address): boolean {
    const one = unmapped(bytes);
    return one.length === 4
        ? one[0] === 127
        : one.slice(0, 15).every((byte) => byte === 0) && one[15] === 1;
}

// value: the addresses Tailscale gives a node on its tailnet: 100.64.0.0/10 and fd7a:115c:a1e0::/48.
function tailnet(bytes: Address): boolean {
    if (bytes.length === 4) {
        return bytes[0] === 100 && Math.floor((bytes[1] ?? 0) / 64) === 1;
    }
    return [0xfd, 0x7a, 0x11, 0x5c, 0xa1, 0xe0].every((byte, at) => bytes[at] === byte);
}

// invariant: a loopback reaches the machine alone, an address of the tailnet its private network, and every other
// address, every interface and the network around the machine, anything that network reaches; a word that is no
// address reaches as widely as any.
export function reachOf(address: string): Reach {
    const bytes = address.includes(':') ? ipv6(address) : ipv4(address);
    if (bytes === undefined) {
        return onNetwork;
    }
    if (loopback(bytes)) {
        return onMachine;
    }
    return tailnet(bytes) ? onTailnet : onNetwork;
}

// value: the widest of the reaches, the machine alone when there is none.
export function widest(reaches: readonly Reach[]): Reach {
    let wide = onMachine;
    for (const one of reaches) {
        if (one > wide) {
            wide = one;
        }
    }
    return wide;
}
