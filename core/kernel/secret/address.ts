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

// invariant: what a tool said of the address it was handed, with no hidden part of it: neither the whole address, nor a
// part or a value of one said alone, as written or decoded.
export function withoutAddress(text: string, address: string): string {
    const { fragment, query, user } = partsOf(address);
    const hidden = [user, query, fragment];
    const pieces = [...hidden, ...hidden.flatMap((part) => part.split(/[&:;=]/u))]
        .flatMap((piece) => [piece, decoded(piece)])
        .filter((piece) => piece.length >= least)
        .toSorted((one, other) => other.length - one.length);
    let said = text.replaceAll(address, () => shownAddress(address));
    for (const piece of pieces) {
        said = said.replaceAll(piece, () => marker);
    }
    return said;
}
