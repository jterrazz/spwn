// value: an http or https URL as the check reads it: its host with no brackets and no port, and the URL written back
// as Go's `net/url` writes a URL it parsed, the one form `curl` is handed.
export type Written = {
    readonly hostname: string;
    readonly url: string;
};

type Mode = 'fragment' | 'path';

const unreserved = /^[\w.~-]$/u;

// invariant: a byte is written as it is in a path when it is unreserved or one of `$&+,/:;=@`, and in a fragment when
// it is also one of `?!()*`; every other byte is escaped, as Go's `shouldEscape` says.
function kept(byte: string, mode: Mode): boolean {
    if (unreserved.test(byte) || '$&+,/:;=@'.includes(byte)) {
        return true;
    }
    return mode === 'fragment' && '?!()*'.includes(byte);
}

// invariant: a part Go keeps as written, its `validEncoded`: each character kept, or one of `!'()*[]%`.
function validEncoded(part: string, mode: Mode): boolean {
    return part.split('').every((one) => kept(one, mode) || "!'()*[]%".includes(one));
}

// value: a part with each `%` and its two hex digits read as the byte they name; undefined when a `%` names none.
function unescaped(part: string): Uint8Array | undefined {
    const bytes: number[] = [];
    const encoded = new TextEncoder().encode(part);
    for (let at = 0; at < encoded.length; at += 1) {
        const byte = encoded[at] ?? 0;
        if (byte !== 0x25) {
            bytes.push(byte);
            continue;
        }
        const hex = String.fromCodePoint(encoded[at + 1] ?? 0, encoded[at + 2] ?? 0);
        if (!/^[\dA-Fa-f]{2}$/u.test(hex)) {
            return undefined;
        }
        bytes.push(Number.parseInt(hex, 16));
        at += 2;
    }
    return Uint8Array.from(bytes);
}

function escaped(bytes: Uint8Array, mode: Mode): string {
    return Array.from(bytes, (byte) => byte)
        .map((byte) => {
            const one = String.fromCodePoint(byte);
            return byte < 0x80 && kept(one, mode)
                ? one
                : `%${byte.toString(16).toUpperCase().padStart(2, '0')}`;
        })
        .join('');
}

// value: a path or a fragment as Go writes it back: as written when Go would keep it so, else read and escaped again;
// undefined when a `%` names no byte, which Go refuses.
function rewritten(part: string, mode: Mode): string | undefined {
    const bytes = unescaped(part);
    if (bytes === undefined) {
        return undefined;
    }
    return validEncoded(part, mode) ? part : escaped(bytes, mode);
}

const hex = /^[\dA-Fa-f]{1,4}$/u;

// value: an address of version 4 as Go's `netip` reads one: four numbers to 255, none with a leading zero.
function ipv4(text: string): boolean {
    const fields = text.split('.');
    return (
        fields.length === 4 &&
        fields.every((field) => /^(?:0|[1-9]\d{0,2})$/u.test(field) && Number(field) <= 255)
    );
}

// value: how many groups of two bytes a run of fields joined by colons holds, an address of version 4 at the end of
// the address counted as two; undefined when a field is none.
function counted(fields: readonly string[], last: boolean): number | undefined {
    const tail = fields.at(-1) ?? '';
    const four = last && tail.includes('.');
    const heads = four ? fields.slice(0, -1) : fields;
    if (!heads.every((field) => hex.test(field)) || (four && !ipv4(tail))) {
        return undefined;
    }
    return fields.length + (four ? 1 : 0);
}

// invariant: an address of version 6 as Go's `netip.ParseAddr` reads one with no zone: groups of one to four hex digits
// joined by colons, at most one `::` that stands for one group of zeros or more, an address of version 4 in place of
// the last two groups only, and eight groups in all.
function groups(text: string): boolean {
    const halves = text.split('::');
    if (halves.length > 2) {
        return false;
    }
    const counts = halves.map((half, at) =>
        half === '' ? 0 : counted(half.split(':'), at === halves.length - 1),
    );
    if (counts.includes(undefined)) {
        return false;
    }
    const total = counts.reduce<number>((sum, one) => sum + (one ?? 0), 0);
    return halves.length === 2 ? total < 8 : total === 8;
}

// value: the host of an authority with no brackets and no port, as Go's `Hostname` answers it for http and https;
// undefined for an authority Go refuses: brackets that do not close, or hold no address of version 6 (one of version 4
// alone, a zone after `%`, which the check refuses alike), or a port that is not digits. A host is read to its first
// colon outside brackets, so a second colon there is a port that is not digits.
function hostOf(authority: string): string | undefined {
    if (authority.startsWith('[')) {
        const closed = authority.lastIndexOf(']');
        const host = authority.slice(1, closed);
        return closed === -1 || !/^(?::\d*)?$/u.test(authority.slice(closed + 1)) || !groups(host)
            ? undefined
            : host;
    }
    const colon = authority.indexOf(':');
    if (colon === -1) {
        return authority;
    }
    return /^\d*$/u.test(authority.slice(colon + 1)) ? authority.slice(0, colon) : undefined;
}

// invariant: a URL Go would refuse is none, and a user in its authority stays in its host, which the check then holds to
// no host; every other is written back as Go writes it: its scheme and authority as typed, its path and fragment escaped
// as Go escapes them, its query as typed.
export function written(check: string): undefined | Written {
    const scheme = check.slice(0, check.indexOf('://'));
    const rest = check.slice(scheme.length + 3);
    const ends = rest.search(/[#/?]/u);
    const authority = ends < 0 ? rest : rest.slice(0, ends);
    const tail = ends < 0 ? '' : rest.slice(ends);
    const hash = tail.indexOf('#');
    const beforeHash = hash === -1 ? tail : tail.slice(0, hash);
    const fragment = hash === -1 ? '' : tail.slice(hash + 1);
    const question = beforeHash.indexOf('?');
    const path = question === -1 ? beforeHash : beforeHash.slice(0, question);
    const hostname = hostOf(authority);
    const writtenPath = rewritten(path, 'path');
    const writtenFragment = rewritten(fragment, 'fragment');
    if (hostname === undefined || writtenPath === undefined || writtenFragment === undefined) {
        return undefined;
    }
    const query = question === -1 ? '' : beforeHash.slice(question);
    const end = writtenFragment === '' ? '' : `#${writtenFragment}`;
    return { hostname, url: `${scheme}://${authority}${writtenPath}${query}${end}` };
}
