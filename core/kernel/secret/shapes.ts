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

// value: the shapes that name their issuer (GitHub, GitLab, Anthropic and any `sk-` key, Stripe, npm, a container
// registry, DigitalOcean, Slack, a Google API key, an AWS access key), the JWT aside: it is read by `jwtAt`. None is
// ever a machine's own data. The npm and registry prefixes are spelt with a class so the word reads as the token's
// prefix, not as the tool.
const issuers: readonly string[] = [
    String.raw`\bgh[opusr]_[A-Za-z0-9_]+`,
    String.raw`\bgithub_pat_[A-Za-z0-9_]+`,
    String.raw`\bsk-ant-[A-Za-z0-9_-]+`,
    String.raw`\bsk-[A-Za-z0-9_-]{16,}`,
    String.raw`\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}`,
    String.raw`\b[n]pm_[A-Za-z0-9]{36}\b`,
    String.raw`\bglpat-[A-Za-z0-9_-]{20,}`,
    String.raw`\b[d]ckr_pat_[A-Za-z0-9_-]{20,}`,
    String.raw`\bdop_v1_[a-f0-9]{64}\b`,
    String.raw`\bAIza[0-9A-Za-z_-]{35}`,
    String.raw`\bxox[abposr]-[A-Za-z0-9-]+`,
    String.raw`\bxapp-[A-Za-z0-9-]+`,
    String.raw`\bAKIA[0-9A-Z]{16}\b`,
    '-----BEGIN [A-Z ]*PRIVATE KEY-----',
];

// invariant: each pattern reads as the oracle's RE2 pattern reads it: `\s` is written out as RE2's four blanks and
// the space, a case-folded pattern takes the `iu` flags so that the long s and the Kelvin sign fold as Go folds them,
// and `\b`, `\w` and `\d` stay ASCII in every other pattern, which takes no `u`.
const issued = new RegExp(issuers.join('|'), 'g');
export const privateKey = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g;
export const header = /(authorization["']?[\t\n\f\r ]*[:=][\t\n\f\r ]*["']?(?:bearer|basic|token)[\t\n\f\r ]+)[^\t\n\f\r "',]+/giu;
const port = /^\d+(?:\/|["'>][,;})\]>])/;
const listPort = /^\d+,/;
const dottedName = /^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
export const query =
    /([?&](?:[\w.-]*(?:token|secret|password|passwd|pwd|signature|sig|credential)s?|(?:x-(?:amz-|goog-)?)?(?:(?:api|access|app|application|auth|client|encryption|id|license|master|private|refresh|secret|security|session|signing|subscription)[_.-]?keys?|key))=)[^&\t\n\f\r #"']+/giu;
const identifier = /^(?:Test|Benchmark|Example|Fuzz)(?:[A-Z][a-z]+)+(?:\d{1,4}(?:[A-Z][a-z]+)*)?$/;
export const run = new RegExp(`${runClass}{${String(runMin)},}`, 'g');
const uuid = /[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}/g;
const digest = /sha(?:1|256|384|512):$/iu;
const integrity = /^sha(?:1|256|384|512)-/;
const scheme = /(?:^|[^a-z])(?:https?|git|[Ss]sh|file)$/iu;
const publicKey = /(?:ssh-(?:ed25519|rsa|dss)|ecdsa-sha2-nistp(?:256|384|521)) $/;

type Span = readonly [number, number];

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

function isTokenLetter(code: number): boolean {
    return isWordLetter(code) || code === 0x2d;
}

function isWordLetter(code: number): boolean {
    return (
        (code >= 0x30 && code <= 0x39) || (code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a) || code === 0x5f
    );
}

function runEnd(text: string, from: number): number {
    let at = from;
    while (at < text.length && isTokenLetter(text.charCodeAt(at))) {
        at += 1;
    }
    return at;
}

function jwtStart(text: string, from: number, to: number): number {
    for (let at = from; at + 3 <= to; at += 1) {
        if (text.startsWith('eyJ', at) && (at === 0 || !isWordLetter(text.charCodeAt(at - 1)))) {
            return at;
        }
    }
    return -1;
}

// invariant: the oracle's JWT shape, `\beyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*`, read in one pass: its
// first part runs to the end of its run of token letters, since a dot is none of them, so a match is a run that holds
// `eyJ` at a word's start, then a dot, a run that is not empty, a dot, and the run after it. The leftmost such start
// at or after `from` is the oracle's leftmost match. A backtracking engine reads the pattern in quadratic time on a
// text of many starts; this scan reads each letter at most twice.
function jwtAt(text: string, from: number): Span | undefined {
    let start = from;
    while (start < text.length) {
        if (!isTokenLetter(text.charCodeAt(start))) {
            start += 1;
            continue;
        }
        const end = runEnd(text, start);
        const second = text.charAt(end) === '.' ? runEnd(text, end + 1) : end;
        if (second > end + 1 && text.charAt(second) === '.') {
            const at = jwtStart(text, start, end);
            if (at >= 0) {
                return [at, runEnd(text, second + 1)];
            }
        }
        start = end;
    }
    return undefined;
}

function issuedAt(text: string, from: number): Span | undefined {
    issued.lastIndex = from;
    const found = issued.exec(text);
    return found === null ? undefined : [found.index, found.index + found[0].length];
}

// value: every shape that names its issuer, leftmost first and apart, as the oracle's one pattern finds them; the
// next match of each reader is kept while it lies ahead, so the text is read once.
export function issuedSpans(text: string): readonly Span[] {
    const spans: Span[] = [];
    let from = 0;
    let byPattern = issuedAt(text, from);
    let byScan = jwtAt(text, from);
    while (byPattern !== undefined || byScan !== undefined) {
        const next = byScan === undefined || (byPattern !== undefined && byPattern[0] < byScan[0]) ? byPattern : byScan;
        if (next === undefined) {
            break;
        }
        spans.push(next);
        from = Math.max(next[1], next[0] + 1);
        if (byPattern !== undefined && byPattern[0] < from) {
            byPattern = issuedAt(text, from);
        }
        if (byScan !== undefined && byScan[0] < from) {
            byScan = jwtAt(text, from);
        }
    }
    return spans;
}

export function replaced(text: string, spans: readonly Span[]): string {
    if (spans.length === 0) {
        return text;
    }
    let kept = '';
    let last = 0;
    for (const [start, end] of spans) {
        kept += text.slice(last, start) + marker;
        last = end;
    }
    return kept + text.slice(last);
}

// value: a word's last `@`, and its last `@` that does not follow a `/`.
function lastAts(text: string, start: number, end: number): Span {
    let at = -1;
    let free = -1;
    for (let index = end - 1; index >= start && free < 0; index -= 1) {
        if (text.charAt(index) !== '@') {
            continue;
        }
        if (at < 0) {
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
    const user = colon < 0 ? info : info.slice(0, colon);
    const password = colon < 0 ? '' : info.slice(colon + 1);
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
    let kept = '';
    let last = 0;
    let end = -1;
    let ats: Span = [-1, -1];
    let from = 0;
    for (;;) {
        const found = text.indexOf('://', from);
        if (found < 0) {
            break;
        }
        const start = found + 3;
        from = start;
        if (start > end) {
            const blank = indexAny(text, blanks, start);
            end = blank < 0 ? text.length : blank;
            ats = lastAts(text, start, end);
        }
        const [at, free] = ats;
        const info = free >= start ? free : at >= start ? at : -1;
        if (info < 0 || !userinfo(text.slice(start, info))) {
            continue;
        }
        kept += text.slice(last, start) + marker;
        last = info;
        from = info;
    }
    return last === 0 ? text : kept + text.slice(last);
}

function shown(text: string): boolean {
    return shownHex.some((length) => text.length === length && trimAll(text, '0123456789abcdef') === '');
}

function tokenSegment(segment: string): boolean {
    return segment.length >= segmentMin && hasLetter(segment) && containsAny(segment, digits) && !shown(segment);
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
    const word = text.slice(start, edge < 0 ? text.length : edge);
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
    return (
        shown(segment) ||
        !(segment === '' || segment.length >= segmentMin || (upper && digit) || (digit && hasLetter(segment) && segment.length >= urlSegmentMin))
    );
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
        !scheme.test(text.slice(0, start - 1)) ||
        containsAny(text.slice(start, at[0]), '?#')
    ) {
        return false;
    }
    const segments = trimAll(text.slice(at[0], at[1]), '/').split('/');
    return segments.length >= 2 && segments.every((segment) => wordOfAPath(segment));
}

function named(text: string, at: Span, found: string): boolean {
    const before = text.slice(0, at[0]);
    return (
        digest.test(before) ||
        integrity.test(found) ||
        (publicKey.test(before) && found.startsWith('AAAA')) ||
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
