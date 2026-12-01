import type { Span } from './issued.ts';
import { marker } from './value.ts';

// value: a pure lowercase hex segment of exactly these lengths is a git object or a sha256 and is shown; every other
// long segment of letters and digits is withheld.
const shownHex: readonly number[] = [40, 64];

// value: a run this long, of these characters, that mixes upper case, lower case and digits is a token whatever its
// segments; any other run is looked at segment by segment, its segments apart by a separator, and a segment this long
// holding a letter and a digit is a token. Neither is one in a path from a root, after a named digest or an
// integrity's algorithm, as a public key's body, or as shown hex. A slug, a git ref, a relative path or a machine's
// name is lower case in short segments, and is shown.
const runMin = 32;
const runClass = '[A-Za-z0-9_+/=-]';
const segmentMin = 20;
const separators = '-_/';

// value: a segment of a URL's path this long that holds a letter and a digit is no word of the path.
const urlSegmentMin = 16;

// value: the characters no URL's user holds: the authority's own ends (`/?#`), and the punctuation data puts after a
// URL that RFC 3986 keeps out of a userinfo, with the comma of a CSV row. A `;` is a user's own (`smb://CORP;bob`).
const userEnds = '/?#",<>[]{}|';

// value: the characters a word of a path from a root starts after.
const wordEdges = ' \t\r\n"\'`([{<,;=:';

const blanks = ' \t\r\n';
const digits = '0123456789';
const uppers = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const lowers = 'abcdefghijklmnopqrstuvwxyz';

// invariant: each pattern reads as the oracle's RE2 pattern reads it: `\s` is written out as RE2's four blanks and
// the space, a case-folded pattern takes the `i` flag beside `u`, so that the long s and the Kelvin sign fold as Go
// folds them, and `\b`, `\w` and `\d` stay ASCII in every other pattern, which takes `u` alone.
export const privateKey =
    /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/gu;
export const header =
    /(?<named>authorization["']?[\t\n\f\r ]*[:=][\t\n\f\r ]*["']?(?:bearer|basic|token)[\t\n\f\r ]+)[^\t\n\f\r "',]+/giu;
const port = /^\d+(?:\/|["'>][,;})\]>])/u;
const listPort = /^\d+,/u;
const dottedName = /^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/u;
export const query =
    /(?<named>[?&](?:[\w.-]*(?:token|secret|password|passwd|pwd|signature|sig|credential)s?|(?:x-(?:amz-|goog-)?)?(?:(?:api|access|app|application|auth|client|encryption|id|license|master|private|refresh|secret|security|session|signing|subscription)[_.-]?keys?|key))=)[^&\t\n\f\r #"']+/giu;
const identifier = /^(?:Test|Benchmark|Example|Fuzz)(?:[A-Z][a-z]+)+(?:\d{1,4}(?:[A-Z][a-z]+)*)?$/u;
export const run = new RegExp(`${runClass}{${String(runMin)},}`, 'gu');
const uuid = /[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}/gu;
const digest = /sha(?:1|256|384|512):$/iu;
const integrity = /^sha(?:1|256|384|512)-/u;
const scheme = /(?:^|[^a-z])(?:https?|git|[Ss]sh|file)$/iu;
const publicKey = /(?:ssh-(?:ed25519|rsa|dss)|ecdsa-sha2-nistp(?:256|384|521)) $/u;

function containsAny(text: string, chars: string): boolean {
    for (const letter of text) {
        if (chars.includes(letter)) {
            return true;
        }
    }
    return false;
}

function indexAny(text: string, chars: string, from: number): number {
    for (let at = from; at < text.length; at += 1) {
        if (chars.includes(text.charAt(at))) {
            return at;
        }
    }
    return -1;
}

function lastIndexAny(text: string, chars: string, end: number): number {
    for (let at = end - 1; at >= 0; at -= 1) {
        if (chars.includes(text.charAt(at))) {
            return at;
        }
    }
    return -1;
}

function trimAll(text: string, chars: string): string {
    let start = 0;
    let end = text.length;
    while (start < end && chars.includes(text.charAt(start))) {
        start += 1;
    }
    while (end > start && chars.includes(text.charAt(end - 1))) {
        end -= 1;
    }
    return text.slice(start, end);
}

// invariant: a pattern ending at `$` reads 32 letters before a run, more than its longest match, as it reads them all.
function before(text: string, end: number): string {
    return text.slice(Math.max(0, end - 32), end);
}

// value: a word's last `@`, and its last `@` that does not follow a `/`.
function lastAts(text: string, start: number, end: number): Span {
    let at = -1;
    let free = -1;
    for (let index = end - 1; index >= start && free === -1; index -= 1) {
        if (text.charAt(index) !== '@') {
            continue;
        }
        if (at === -1) {
            at = index;
        }
        if (text.charAt(index - 1) !== '/') {
            free = index;
        }
    }
    return [at, free];
}

function hasLetter(text: string): boolean {
    return containsAny(text, uppers + lowers);
}

function tokenUser(user: string): boolean {
    return Buffer.byteLength(user) >= 16 && hasLetter(user) && containsAny(user, digits);
}

function userinfo(info: string): boolean {
    const colon = info.indexOf(':');
    const user = colon === -1 ? info : info.slice(0, colon);
    const password = colon === -1 ? '' : info.slice(colon + 1);
    if (containsAny(user, userEnds)) {
        return false;
    }
    if (password !== '') {
        return !port.test(password) && (!listPort.test(password) || !dottedName.test(user));
    }
    return tokenUser(user);
}

// invariant: a URL's userinfo runs from `://` to the word's last `@` that does not follow a `/` (its last `@` when
// each one does), whatever it holds short of whitespace, so a password holding an `@`, a quote, a `<` or a `/`, or
// ending in one, is withheld whole. It is withheld when it holds a password, or when its user alone is token-shaped. A
// user holds none of userEnds, so a URL followed by data (a JSON value, a CSV row) is no userinfo. A password of
// digits is a host's port when a path or a quote or `>` that closes a value before one of `,;})]>` follows it, or a
// `,` after a dotted host name; any other password that opens with digits is withheld. Each word's `@`s are read
// once, whatever number of `://` it holds, so the scan is linear in the text.
export function credentials(text: string): string {
    let words = '';
    let last = 0;
    let end = -1;
    let ats: Span = [-1, -1];
    for (
        let found = text.indexOf('://');
        found !== -1;
        found = text.indexOf('://', Math.max(found + 3, last))
    ) {
        const start = found + 3;
        if (start > end) {
            const blank = indexAny(text, blanks, start);
            end = blank === -1 ? text.length : blank;
            ats = lastAts(text, start, end);
        }
        const [at, free] = ats;
        const info = free >= start ? free : at >= start ? at : -1;
        if (info === -1 || !userinfo(text.slice(start, info))) {
            continue;
        }
        words += text.slice(last, start) + marker;
        last = info;
    }
    return last === 0 ? text : words + text.slice(last);
}

function shown(text: string): boolean {
    return shownHex.some(
        (length) => text.length === length && trimAll(text, '0123456789abcdef') === '',
    );
}

function tokenSegment(segment: string): boolean {
    return (
        segment.length >= segmentMin &&
        hasLetter(segment) &&
        containsAny(segment, digits) &&
        !shown(segment)
    );
}

function mixed(text: string): boolean {
    return containsAny(text, uppers) && containsAny(text, lowers) && containsAny(text, digits);
}

// invariant: a path from a root is a word that starts at `/` or `~` (not after a `:`, as in a URL's `://`, except a
// `file:` URL's) and holds two segments and more of a path's characters, so a base64 secret that starts at a `/` is
// no path.
function inPath(text: string, at: number): boolean {
    const start = lastIndexAny(text, wordEdges, at) + 1;
    const edge = indexAny(text, wordEdges, start);
    const word = text.slice(start, edge === -1 ? text.length : edge);
    if (!word.startsWith('/') && !word.startsWith('~')) {
        return false;
    }
    if (start > 0 && text.charAt(start - 1) === ':' && !text.slice(0, start).endsWith('file:')) {
        return false;
    }
    if (containsAny(word, '+=')) {
        return false;
    }
    return word.split('/').filter((segment) => segment !== '').length >= 2;
}

function wordOfAPath(segment: string): boolean {
    const upper = containsAny(segment, uppers);
    const digit = containsAny(segment, digits);
    const long =
        segment.length >= segmentMin ||
        (digit && hasLetter(segment) && segment.length >= urlSegmentMin);
    return shown(segment) || !(segment === '' || long || (upper && digit));
}

// invariant: a run in a URL's path (after an http, https, git, ssh or file scheme's `://`, before any `?` or `#`) is
// no token when it holds two segments and more between `/` and each is a word: shorter than a token's segment, not
// mixing upper case with digits, and shorter than a URL's segment when it holds a letter and a digit, or shown hex.
// A query's value and a fragment are read by the other shapes.
function urlWords(text: string, at: Span): boolean {
    const start = lastIndexAny(text, wordEdges, at[0]) + 1;
    if (
        start === 0 ||
        text.charAt(start - 1) !== ':' ||
        !text.startsWith('//', start) ||
        !scheme.test(before(text, start - 1)) ||
        containsAny(text.slice(start, at[0]), '?#')
    ) {
        return false;
    }
    const segments = trimAll(text.slice(at[0], at[1]), '/').split('/');
    return segments.length >= 2 && segments.every((segment) => wordOfAPath(segment));
}

function named(text: string, at: Span, found: string): boolean {
    return (
        digest.test(before(text, at[0])) ||
        integrity.test(found) ||
        (publicKey.test(before(text, at[0])) && found.startsWith('AAAA')) ||
        identifier.test(found) ||
        urlWords(text, at)
    );
}

function segmented(text: string, at: Span, found: string): boolean {
    let start = 0;
    for (let index = 0; index <= found.length; index += 1) {
        if (index < found.length && !separators.includes(found.charAt(index))) {
            continue;
        }
        if (tokenSegment(found.slice(start, index)) && !inPath(text, at[0] + start)) {
            return true;
        }
        start = index + 1;
    }
    return false;
}

export function bare(text: string, at: Span): boolean {
    const found = text.slice(at[0], at[1]);
    if (named(text, at, found)) {
        return false;
    }
    if (mixed(found) && !inPath(text, at[0])) {
        return true;
    }
    for (const match of found.matchAll(uuid)) {
        if (!inPath(text, at[0] + match.index)) {
            return true;
        }
    }
    return segmented(text, at, found);
}
