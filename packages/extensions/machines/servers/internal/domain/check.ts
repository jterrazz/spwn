import { written } from './url.ts';

// value: what Spwn asks to know a server is healthy, one of two: an http or https URL with a host, which answers
// healthy with a status under 400, or a host and a port, which answer healthy by accepting a connection.
export type Check = {
    readonly url: string;
    readonly host: string;
    readonly port: number;
};

const none: Check = { host: '', port: 0, url: '' };

// value: a host as a check names it: a name of letters, digits, dots and dashes, never a dash first, or an address of
// version 6 written between brackets.
const named = /^[\dA-Za-z](?:[\d.A-Za-z-]*[\dA-Za-z])?$/u;
const address = /^\[[\d.:A-Fa-f]+\]$/u;

// value: a character a shell or a terminal reads: a space, a control character, or DEL.
function unprintable(check: string): boolean {
    for (let at = 0; at < check.length; at += 1) {
        const code = check.codePointAt(at) ?? 0;
        if (code <= 0x20 || code === 0x7f) {
            return true;
        }
    }
    return false;
}

function hostAndPort(check: string): readonly [Check, boolean] {
    const at = check.lastIndexOf(':');
    if (at === -1) {
        return [none, false];
    }
    let host = check.slice(0, at);
    const port = check.slice(at + 1);
    const number = /^-?\d+$/u.test(port) ? Number(port) : Number.NaN;
    if (!Number.isInteger(number) || number < 1 || number > 65_535 || String(number) !== port) {
        return [none, false];
    }
    if (address.test(host)) {
        host = host.slice(1, -1);
    } else if (!named.test(host)) {
        return [none, false];
    }
    return [{ host, port: number, url: '' }, true];
}

// invariant: a check is a URL of http or https with a host and nothing a shell or a terminal reads, or a host and a
// port from 1 to 65535; a host that opens with a dash is none, so no check is ever read as an option of the program
// that asks it.
export function parse(check: string): readonly [Check, boolean] {
    if (unprintable(check)) {
        return [none, false];
    }
    if (check.startsWith('http://') || check.startsWith('https://')) {
        const read = written(check);
        if (
            read === undefined ||
            (!named.test(read.hostname) && !address.test(`[${read.hostname}]`))
        ) {
            return [none, false];
        }
        return [{ host: '', port: 0, url: read.url }, true];
    }
    return hostAndPort(check);
}

// invariant: a check as an answer carries it stops before its query and its fragment, either of which may hold a
// secret: a URL is said to its path alone, a host and a port as kept; the history and `probe` hold the URL whole.
export function shown(check: string): string {
    const cut = check.search(/[#?]/u);
    return cut === -1 ? check : check.slice(0, cut);
}

// value: the command the machine runs to ask its check, bounded to five seconds: `curl` for a URL, with no redirect
// followed, and `nc -z` for a host and a port, each the system's own by its path, so a program of that name the person
// keeps first on their PATH never answers for the server. It answers 0 when the check is healthy.
export function probe(check: Check): readonly string[] {
    if (check.url !== '') {
        return ['/usr/bin/curl', '-fsS', '-o', '/dev/null', '--max-time', '5', '--', check.url];
    }
    return ['/usr/bin/nc', '-z', '-w', '5', check.host, String(check.port)];
}
