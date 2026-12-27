// value: what `ifconfig` says of a Mac: every IPv4 address it holds, and each network it gives the guests behind it,
// the address of its bridge and the mask of that network, as unsigned numbers.
export type Bridges = {
    readonly own: readonly number[];
    readonly behind: readonly (readonly [address: number, mask: number])[];
};

const octet = /^(?:0|[1-9]\d{0,2})$/u;

// value: an IPv4 written as four decimal octets, as one unsigned number; none for anything else.
function quad(text: string): number | undefined {
    const parts = text.split('.');
    if (parts.length !== 4 || !parts.every((part) => octet.test(part))) {
        return undefined;
    }
    const bytes = parts.map(Number);
    if (bytes.some((byte) => byte > 255)) {
        return undefined;
    }
    return bytes.reduce((sum, byte) => sum * 256 + byte, 0);
}

// value: a mask as `ifconfig` on a Mac writes it, `0xffffff00`, or dotted.
function maskOf(text: string): number | undefined {
    return /^0x[\da-f]{8}$/iu.test(text) ? Number.parseInt(text.slice(2), 16) : quad(text);
}

const interfaceLine = /^(?<face>[\w.]+): /u;
const inetLine = /^\s+inet (?<address>\S+) .*?netmask (?<mask>\S+)/u;
const bridge = /^bridge\d+$/u;

// value: the address an `inet` line of `ifconfig` names, and the mask it says, each none when it says none.
function inetOf(line: string): readonly [number | undefined, number | undefined] {
    const inet = inetLine.exec(line)?.groups;
    return [quad(inet?.address ?? ''), maskOf(inet?.mask ?? '')];
}

// invariant: the networks behind a Mac are those of its bridges alone, the interfaces the hypervisor gives its guests
// behind it (`bridge100` for the first); every address of every interface is the Mac's own.
export function bridgesOf(said: string): Bridges {
    const own: number[] = [];
    const behind: (readonly [number, number])[] = [];
    let face = '';
    for (const line of said.split('\n')) {
        face = interfaceLine.exec(line)?.groups?.face ?? face;
        const [address, mask] = inetOf(line);
        if (address !== undefined) {
            own.push(address);
        }
        if (address !== undefined && mask !== undefined && bridge.test(face)) {
            behind.push([address, mask]);
        }
    }
    return { behind, own };
}

// value: how many addresses an IPv4 mask holds.
const all = 2 ** 32;

function within(address: number, network: readonly [number, number]): boolean {
    const [at, mask] = network;
    const size = all - mask;
    const host = address % size;
    return Math.floor(address / size) === Math.floor(at / size) && host !== 0 && host !== size - 1;
}

// invariant: an address is a guest's behind the Mac only when it is an IPv4 inside a network the Mac gives its guests,
// neither that network's own address nor its broadcast, and none of the Mac's own: `0.0.0.0`, a loopback, the Mac's
// address on any interface, and an address of the network around the Mac are none.
export function behindMac(address: string, bridges: Bridges): boolean {
    const asked = quad(address);
    return (
        asked !== undefined &&
        !bridges.own.includes(asked) &&
        bridges.behind.some((network) => within(asked, network))
    );
}
