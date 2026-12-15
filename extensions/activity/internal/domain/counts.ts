import { fields, integer, sum } from './words.ts';

function partition(name: string, devices: ReadonlyMap<string, number>): boolean {
    return [...devices.keys()].some((other) => other !== name && name.startsWith(other));
}

// invariant: what the disks of a Linux kernel wrote is read from `/proc/diskstats`: the seventh count of each device,
// in sectors of 512 bytes, summed over the disks alone. A loop device, a device of RAM, one the mapper makes, and a
// partition, a device whose name extends the name of another, are not counted, so no byte is counted twice. A line
// that is not a device, or a count that is no number, is not read.
export function diskstats(said: string): number {
    const written = new Map<string, number>();
    for (const line of said.trim().split('\n')) {
        const found = fields(line);
        const sectors = found.length < 10 ? undefined : integer(found[9] ?? '');
        if (sectors === undefined || sectors < 0) {
            throw new Error('the machine did not say what its disks wrote');
        }
        written.set(found[2] ?? '', sectors);
    }
    const counted = [...written].filter(
        ([name]) =>
            !name.startsWith('loop') &&
            !name.startsWith('ram') &&
            !name.startsWith('dm-') &&
            !partition(name, written),
    );
    return sum(counted.map(([, sectors]) => sectors * 512));
}

// invariant: what the network of a Linux kernel received is read from `/proc/net/dev`: the first count after the name
// of each interface, in bytes, summed over every interface but the loopback. A table with no interface, or a count
// that is no number, is not read.
export function netDev(said: string): number {
    const refused = new Error('the machine did not say what its network received');
    let total = 0;
    let read = false;
    for (const line of said.split('\n')) {
        const colon = line.indexOf(':');
        const name = (colon === -1 ? line : line.slice(0, colon)).trim();
        if (colon === -1 || name.includes('|')) {
            continue;
        }
        const first = fields(line.slice(colon + 1))[0];
        const bytes = first === undefined ? undefined : integer(first);
        if (bytes === undefined || bytes < 0) {
            throw refused;
        }
        read = true;
        total += name === 'lo' ? 0 : bytes;
    }
    if (!read) {
        throw refused;
    }
    return total;
}

// invariant: what the network of a Mac received is read from `netstat -ibn`, numbers alone, since a name looked up for
// each address took 5 s of a 2 s beat on a Mac (E2E-FIX-A #8): the bytes in of the row of each link, the
// fifth count from the end of its line, summed over every link but the loopback; the rows of an address repeat the
// link's and are not counted. A table with no link, or a count that is no number, is not read.
export function netstat(said: string): number {
    const refused = new Error('the machine did not say what its network received');
    let total = 0;
    let read = false;
    for (const line of said.split('\n')) {
        const found = fields(line);
        if (found.length < 7 || !(found[2] ?? '').startsWith('<Link#')) {
            continue;
        }
        const bytes = integer(found.at(-5) ?? '');
        if (bytes === undefined || bytes < 0) {
            throw refused;
        }
        read = true;
        total += (found[0] ?? '').startsWith('lo') ? 0 : bytes;
    }
    if (!read) {
        throw refused;
    }
    return total;
}

// value: how `ioreg` names the bytes a disk driver of a Mac wrote.
const written = '"Bytes (Write)"=';

// invariant: what the disks of a Mac wrote is read from the statistics `ioreg` prints of each disk driver: its bytes
// written, summed over the drivers. A listing with no such count, or a count that is no number, is not read.
export function ioreg(said: string): number {
    const parts = said.split(written);
    const counts = parts.slice(1).map((part) => integer(/^\d*/u.exec(part)?.[0] ?? ''));
    if (parts.length < 2 || counts.includes(undefined)) {
        throw new Error('the machine did not say what its disks wrote');
    }
    return sum(counts.map((count) => count ?? 0));
}
