import { ordinary } from './ordinary.ts';
import { kept } from './screen.ts';
import { marker } from './value.ts';

// value: an address in its parts: what is before its user, its user part, its host and path, its query and its fragment.
const parts =
    /^(?<scheme>(?:[a-z][\w+.-]*:)?\/\/)?(?:(?<user>[^/?#]*)@)?(?<place>[^?#]*)(?:\?(?<query>[^#]*))?(?:#(?<fragment>[\s\S]*))?$/iu;

type Parts = Readonly<Record<'fragment' | 'place' | 'query' | 'scheme' | 'user', string>>;

function partsOf(address: string): Parts {
    const {
        fragment = '',
        place = '',
        query = '',
        scheme = '',
        user = '',
    } = parts.exec(address)?.groups ?? {};
    return { fragment, place, query, scheme, user };
}

// invariant: what is shown of an address, decided here for every surface: its scheme, its host and its path. A user
// part, a query and a fragment may each carry a secret of any shape, so each reads the marker in its place, and one
// that changed is never seen here: whatever compares two addresses compares them whole.
export function shownAddress(address: string): string {
    const { fragment, place, query, scheme, user } = partsOf(kept(address));
    return [
        scheme,
        user === '' ? '' : `${marker}@`,
        place,
        query === '' ? '' : `?${marker}`,
        fragment === '' ? '' : `#${marker}`,
    ].join('');
}

// value: what is said beside an address that holds a user part: which host it reaches, so that a user that imitates a
// host is seen for what it is and never repeated; nothing for any other address.
export function userPart(address: string): string {
    const { place, user } = partsOf(kept(address));
    const [host = ''] = place.split('/');
    return user === ''
        ? ''
        : ` (what stands before the @ is a user part, not the host: the host is ${host})`;
}

const inWords = /[a-z][a-z\d+.-]*:\/\/\S+/giu;

// value: a sentence whose addresses are each shown as `shownAddress` shows them, the marks that end a sentence kept.
export function shownAddresses(text: string): string {
    return text.replaceAll(inWords, (found) => {
        const address = found.replace(/["'),.:;\]]+$/u, '');
        return `${shownAddress(address)}${found.slice(address.length)}`;
    });
}

// value: the words of a command as a sentence says them: one that is an address is shown as an address.
export function shownWords(words: readonly string[]): readonly string[] {
    return words.map((word) => (/^https?:\/\/\S+$/iu.test(word) ? shownAddress(word) : word));
}

// value: the shortest piece of a hidden part looked for by itself: a shorter one may be any word of a sentence.
const least = 8;

function decoded(text: string): string {
    try {
        return decodeURIComponent(text);
    } catch {
        return text;
    }
}

// value: what a query or a fragment may hold of a secret: each value, whole and in its pieces, but an ordinary one; a
// name only when it stands alone, with no value.
function hiddenIn(part: string): readonly string[] {
    return part.split(/[&;]/u).flatMap((pair) => {
        const at = pair.indexOf('=');
        const [name, value] = at === -1 ? ['', pair] : [pair.slice(0, at), pair.slice(at + 1)];
        return [value, ...value.split(/[:=]/u)].filter((one) => !ordinary(name, decoded(one)));
    });
}

// invariant: what a tool said of the address it was handed, with no hidden part of it: neither the whole address, nor a
// part or a value of one said alone, as written or decoded. What cannot be a secret (`ordinary`) stays, so the tool's
// own sentence is still read: « unsupported platform linux-arm64 ».
export function withoutAddress(text: string, address: string): string {
    const { fragment, query, user } = partsOf(address);
    const hidden = [user, ...user.split(':'), query, ...hiddenIn(query)];
    const pieces = [...hidden, fragment, ...hiddenIn(fragment)]
        .flatMap((piece) => [piece, decoded(piece)])
        .filter((piece) => piece.length >= least)
        .toSorted((one, other) => other.length - one.length);
    let said = text.replaceAll(address, () => shownAddress(address));
    for (const piece of pieces) {
        said = said.replaceAll(piece, () => marker);
    }
    return said;
}
