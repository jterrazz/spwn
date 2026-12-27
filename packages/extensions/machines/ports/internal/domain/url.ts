// value: a host as a declared URL names it: a name of letters, digits, dots and dashes, never a dash first or last, or
// an address of version 6 written between brackets; then, when said, a colon and a port of digits.
const authority = /^(?:[\dA-Za-z](?:[\d.A-Za-z-]*[\dA-Za-z])?|\[[\d.:A-Fa-f]+\])(?::\d{1,5})?$/u;

const schemes: readonly string[] = ['https://', 'http://'];

// value: a character a shell or a terminal reads: a space, a control character, or DEL.
function unprintable(text: string): boolean {
    for (let at = 0; at < text.length; at += 1) {
        const code = text.codePointAt(at) ?? 0;
        if (code <= 0x20 || code === 0x7f) {
            return true;
        }
    }
    return false;
}

// invariant: where a declared port is reached is a URL of http or https with a host and nothing a shell or a terminal
// reads; its authority is a host and a port alone, so a URL that names a user, with or without a password, is none.
export function reachable(url: string): boolean {
    const scheme = schemes.find((one) => url.startsWith(one));
    if (scheme === undefined || unprintable(url)) {
        return false;
    }
    const rest = url.slice(scheme.length);
    const ends = rest.search(/[#/?]/u);
    return authority.test(ends === -1 ? rest : rest.slice(0, ends));
}

// invariant: a declared URL as an answer carries it stops before its query and its fragment, either of which may hold
// a secret: it is said by its scheme, its host, its port and its path alone. A URL kept that is none, written before
// a declaration refused one, is not said at all.
export function shown(url: string): string | undefined {
    if (!reachable(url)) {
        return undefined;
    }
    const cut = url.search(/[#?]/u);
    return cut === -1 ? url : url.slice(0, cut);
}
