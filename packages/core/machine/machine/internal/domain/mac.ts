// value: a paired Mac as the link knows it: its address on the local network, which its pre-boot sshd answers at,
// and its hardware address, which a Wake-on-LAN packet names; either empty when the link knows none.
export type Paired = {
    readonly address: string;
    readonly hardware: string;
    readonly state?: 'awake' | 'preboot' | 'sleeping';
};

// value: the names a device takes, as `packages/core/engine/device` names them (its domain's `named`, which its contract does
// not export): a small letter, then small letters, digits and dashes, 63 at most.
const device = /^[a-z][a-z0-9-]{0,62}$/u;

// invariant: a paired Mac is asked of the book under a device's name alone, so no name climbs out of a folder.
export function deviceNamed(name: string): boolean {
    return device.test(name);
}

// value: an address ssh dials as a host and never reads as an option: a name or an IPv4 address, of letters, digits,
// dots and dashes, that does not start with a dash; or an IPv6 address, of hexadecimal digits and colons.
const host = /^(?:[A-Za-z0-9][A-Za-z0-9.-]*|[0-9A-Fa-f]*:[0-9A-Fa-f:]*)$/u;

// value: whether ssh reads the address as a host to dial and nothing else.
export function addressed(address: string): boolean {
    return host.test(address);
}

const twoDigits = /^[0-9A-Fa-f]{2}$/u;

// invariant: a Wake-on-LAN packet is six bytes 0xFF, then the Mac's hardware address of six bytes sixteen times; a
// hardware address that is not six bytes, each two hexadecimal digits apart by colons or dashes, is no packet, and
// nothing is sent.
export function packet(hardware: string): Uint8Array | undefined {
    const parts = hardware.split(/[:-]/u).filter((part) => part !== '');
    if (
        parts.length !== 6 ||
        hardware.length !== 17 ||
        !parts.every((part) => twoDigits.test(part))
    ) {
        return undefined;
    }
    const address = parts.map((part) => Number.parseInt(part, 16));
    return Uint8Array.from([
        ...Array.from({ length: 6 }, () => 0xff),
        ...Array.from({ length: 16 }, () => address).flat(),
    ]);
}

// value: a path joined from its parts and made clean as Go's `path.Join` makes it: one slash between parts, `.` and
// `..` read, a path that climbs above its root kept at the root.
export function joined(...parts: readonly string[]): string {
    const whole = parts.filter((part) => part !== '').join('/');
    if (whole === '') {
        return '';
    }
    const rooted = whole.startsWith('/');
    let kept: readonly string[] = [];
    for (const word of whole.split('/')) {
        kept = read(kept, word, rooted);
    }
    const path = kept.join('/');
    if (rooted) {
        return `/${path}`;
    }
    return path === '' ? '.' : path;
}

// value: the words of a path kept so far, once one more is read: nothing for an empty word or `.`; `..` takes the last
// word back, or stays at the head of a path that is not rooted, or goes at its root.
function read(kept: readonly string[], word: string, rooted: boolean): readonly string[] {
    if (word === '' || word === '.') {
        return kept;
    }
    if (word !== '..') {
        return [...kept, word];
    }
    if (kept.length > 0 && kept.at(-1) !== '..') {
        return kept.slice(0, -1);
    }
    return rooted ? kept : [...kept, word];
}
