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

// value: whether a field of an address of version 4 is one as Go's `netip` reads it: a number to 255, with no leading
// zero.
function octet(field: string): boolean {
    return /^(?:0|[1-9]\d{0,2})$/u.test(field) && Number(field) <= 255;
}

// invariant: an address of version 6 as Go's `netip.ParseAddr` reads one with no zone: groups of one to four hex digits
// joined by colons, at most one `::` that stands for one group of zeros or more, an address of version 4 in place of
// the last two groups only, and sixteen bytes in all.
function groups(text: string): boolean {
    let rest = text;
    let ellipsis = -1;
    let filled = 0;
    if (rest.startsWith('::')) {
        ellipsis = 0;
        rest = rest.slice(2);
        if (rest === '') {
            return true;
        }
    }
    while (filled < 16) {
        const digits = /^[\dA-Fa-f]*/u.exec(rest)?.[0] ?? '';
        if (digits.length === 0 || digits.length > 4) {
            return false;
        }
        if (rest[digits.length] === '.') {
            const fields = rest.split('.');
            if (
                (ellipsis < 0 && filled !== 12) ||
                filled + 4 > 16 ||
                fields.length !== 4 ||
                !fields.every(octet)
            ) {
                return false;
            }
            rest = '';
            filled += 4;
            break;
        }
        filled += 2;
        rest = rest.slice(digits.length);
        if (rest === '') {
            break;
        }
        if (!rest.startsWith(':') || rest.length === 1) {
            return false;
        }
        rest = rest.slice(1);
        if (rest.startsWith(':')) {
            if (ellipsis >= 0) {
                return false;
            }
            ellipsis = filled;
            rest = rest.slice(1);
            if (rest === '') {
                break;
            }
        }
    }
    return rest === '' && (filled < 16 ? ellipsis >= 0 : ellipsis < 0);
}

// invariant: the text between brackets is an address of version 6, never one of version 4 alone, as Go reads it: the
// first of `.`, `:` and `%` it holds is a colon. A zone, after `%`, is refused here and by the check alike.
function bracketed(text: string): boolean {
    return /^[^%.:]*:/u.test(text) && !text.includes('%') && groups(text);
}

// value: the host of an authority with no brackets and no port, as Go's `Hostname` answers it for http and https;
// undefined for an authority Go refuses: a bracket that opens past the first character, brackets that do not close or
// hold no address of version 6, a port that is not digits, or a second colon outside brackets.
function hostOf(authority: string): string | undefined {
    const opened = authority.lastIndexOf('[');
    if (opened > 0) {
        return undefined;
    }
    if (opened === 0) {
        const closed = authority.lastIndexOf(']');
        const host = authority.slice(1, closed);
        return closed === -1 ||
            !/^(?::\d*)?$/u.test(authority.slice(closed + 1)) ||
            !bracketed(host)
            ? undefined
            : host;
    }
    const colon = authority.indexOf(':');
    if (colon === -1) {
        return authority;
    }
    return colon === authority.lastIndexOf(':') && /^\d*$/u.test(authority.slice(colon + 1))
        ? authority.slice(0, colon)
        : undefined;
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
