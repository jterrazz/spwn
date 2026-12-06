import { badAddress, signedAddress } from '../../contract/modes.ts';

// value: the git address of a shared source, as it was checked: over https or ssh alone.
export type Address = string;

// value: the short ssh form git reads, `user@host:path`, which names no scheme; the space Go's `\s` reads is ASCII's.
const scp = /^(?:[A-Za-z0-9._-]+@)?[A-Za-z0-9.-]+:[^/][^\t\n\f\r ]*$/u;

// value: what Go's `net/url` reads of an address with a scheme, the parts the Library judges: the scheme in small
// letters, whether a sign-in is written before the host, whether it holds a password and whether it is the user `git`
// alone, the host without its port, and whether the address is opaque, a scheme with no `//` after it.
type Parsed = {
    readonly git: boolean;
    readonly host: string;
    readonly opaque: boolean;
    readonly password: boolean;
    readonly scheme: string;
    readonly user: boolean;
};

// value: an address the system's git reaches, as its typed program says one: `https://` or `ssh://` written in small
// letters, or the short ssh form with its user, `user@host:path`; the space Go's `\s` reads is ASCII's.
const reached =
    /^(?:https:\/\/[^\t\n\f\r /@]+\/[^\t\n\f\r ]+|ssh:\/\/[^\t\n\f\r ]+|[\w.-]+@[A-Za-z0-9.-]+:[^\t\n\f\r ]+)$/u;

const schemed = /^[A-Za-z][A-Za-z0-9+.-]*:/u;
const escape = /%(?![0-9A-Fa-f]{2})/u;
const hostWord = /^[A-Za-z0-9\-._~!$&'()*+,;=:<>"\u0080-￿]*$/u;
const userWord = /^[A-Za-z0-9\-._~!$&'()*+,;=:%@]*$/u;
const port = /^(?::\d*)?$/u;

// value: whether a text holds a byte of control, which Go's `url.Parse` refuses.
function controlled(written: string): boolean {
    for (let at = 0; at < written.length; at += 1) {
        const code = written.codePointAt(at) ?? 0;
        if (code < 0x20 || code === 0x7f) {
            return true;
        }
    }
    return false;
}

function authorityOf(authority: string, scheme: string): Parsed | undefined {
    const at = authority.lastIndexOf('@');
    const userinfo = at === -1 ? '' : authority.slice(0, at);
    if (at !== -1 && !userWord.test(userinfo)) {
        return undefined;
    }
    return hostOf(authority.slice(at + 1), {
        git: userinfo === 'git',
        password: userinfo.includes(':'),
        scheme,
        user: at !== -1,
    });
}

// invariant: an address is read as Go's `url.Parse` reads one, for what the Library judges of it, and refused where it
// refuses one: a byte of control, an escape that is not two hexadecimal digits, a sign-in or a host written with a
// character it does not take, a port that is not digits; anything refused is undefined.
function parsed(written: string): Parsed | undefined {
    const scheme = schemed.exec(written)?.[0] ?? '';
    if (controlled(written) || escape.test(written) || scheme === '') {
        return undefined;
    }
    const rest = (written.slice(scheme.length).split('#')[0] ?? '').split('?')[0] ?? '';
    const lowered = scheme.slice(0, -1).toLowerCase();
    if (!rest.startsWith('//')) {
        const opaque = !rest.startsWith('/');
        return { git: false, host: '', opaque, password: false, scheme: lowered, user: false };
    }
    return authorityOf(rest.slice(2).split('/')[0] ?? '', lowered);
}

function hostOf(hostport: string, said: Omit<Parsed, 'host' | 'opaque'>): Parsed | undefined {
    if (hostport.startsWith('[')) {
        const close = hostport.indexOf(']');
        if (close === -1 || !port.test(hostport.slice(close + 1))) {
            return undefined;
        }
        return { ...said, host: hostport.slice(1, close), opaque: false };
    }
    const colon = hostport.lastIndexOf(':');
    const host = colon === -1 ? hostport : hostport.slice(0, colon);
    if ((colon !== -1 && !port.test(hostport.slice(colon))) || !hostWord.test(host)) {
        return undefined;
    }
    return { ...said, host, opaque: false };
}

// invariant: what an address carried before its host, and from its query or its fragment on, is never said back.
function hidden(said: string): string {
    const ending = said.search(/[?#]/u);
    const written = ending === -1 ? said : `${said.slice(0, ending)}…`;
    const cut = written.indexOf('://');
    if (cut === -1) {
        const at = written.indexOf('@');
        if (at !== -1 && !written.slice(0, at).includes('/')) {
            return `…@${written.slice(at + 1)}`;
        }
        return written;
    }
    const rest = written.slice(cut + 3);
    const at = rest.indexOf('@');
    return at === -1 ? written : `${written.slice(0, cut)}://…@${rest.slice(at + 1)}`;
}

// invariant: the short ssh form names a host and a path, never a path of this Mac, and a sign-in before its host, a
// password or a user other than `git`, is refused.
function shortForm(written: string): Address {
    if (!scp.test(written) || /^[/.~]/u.test(written)) {
        throw badAddress.of(hidden(written));
    }
    const user = written.split('@')[0] ?? '';
    if (written.includes('@') && user !== 'git') {
        throw signedAddress.of(hidden(written));
    }
    return written;
}

// invariant: a shared source is a repository reached over https or ssh, and nothing else: no path, no `file://`, no
// `http://`, no transport git would run as a program, and nothing the system's git refuses to reach, a scheme in
// capitals or a short form with no user. An address that carries a sign-in, a query or a fragment, where a token may
// stand, is refused, and the refusal never repeats what it carried.
export function addressed(written: string): Address {
    if (/[ \t\n]/u.test(written) || written.startsWith('-') || written.includes('::')) {
        throw badAddress.of(hidden(written));
    }
    if (/[?#]/u.test(written)) {
        throw signedAddress.of(hidden(written));
    }
    if (!written.includes('://')) {
        return reachable(shortForm(written));
    }
    const url = parsed(written);
    if (url === undefined || url.host === '' || url.opaque) {
        throw badAddress.of(hidden(written));
    }
    if (carriesSignIn(url)) {
        throw signedAddress.of(hidden(written));
    }
    if (url.scheme !== 'https' && url.scheme !== 'ssh') {
        throw badAddress.of(hidden(written));
    }
    return reachable(written);
}

function reachable(written: string): Address {
    if (!reached.test(written)) {
        throw badAddress.of(hidden(written));
    }
    return written;
}

// value: whether an address carries a sign-in git would keep: any user over https, over ssh a password or a user other
// than `git`, which may be a token.
function carriesSignIn(url: Parsed): boolean {
    return url.scheme === 'https'
        ? url.user
        : url.scheme === 'ssh' && (url.password || (url.user && !url.git));
}

function cutOnce(written: string, by: string): readonly [string, string, boolean] {
    const at = written.indexOf(by);
    return at === -1
        ? [written, '', false]
        : [written.slice(0, at), written.slice(at + by.length), true];
}

function trimmed(written: string, cut: string): string {
    let held = written;
    while (held.startsWith(cut)) {
        held = held.slice(cut.length);
    }
    while (held.endsWith(cut)) {
        held = held.slice(0, -cut.length);
    }
    return held;
}

function withoutSuffix(written: string, suffix: string): string {
    return written.endsWith(suffix) ? written.slice(0, -suffix.length) : written;
}

function key(address: string): string {
    let written = address;
    let host = '';
    let repository = written;
    const [, rest, hasScheme] = cutOnce(written, '://');
    if (hasScheme) {
        const [, after, signed] = cutOnce(rest, '@');
        [host, repository] = cutOnce(signed ? after : rest, '/');
    } else {
        const [, after, signed] = cutOnce(written, '@');
        if (signed) {
            written = after;
        }
        [host, repository] = cutOnce(written, ':');
    }
    repository = withoutSuffix(withoutSuffix(trimmed(repository, '/'), '.git'), '/');
    return `${host.toLowerCase()}/${repository}`;
}

// value: the same repository written another way: by its host, any case, and its path, without `.git` or the user.
export function same(address: string, other: string): boolean {
    return key(address) === key(other);
}
