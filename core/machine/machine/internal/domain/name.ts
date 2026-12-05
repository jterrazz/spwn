import { badName, taken, thisMacName } from '../../contract/modes.ts';
import type { Machine } from './machine.ts';

// value: the most code points a machine's name holds, once it is NFC.
export const mostName = 64;

// value: the slugs of the computer itself: a name whose id would be one of them is This Mac's, never a machine's.
const computer = new Set(['this-mac', 'thismac']);

// value: what a name never holds besides a control character: the line and paragraph separators, the bidi controls,
// the zero-width space and the byte order mark, each of which can hide or disguise what the name says.
const hidden = new Set([
    0x20_28, 0x20_29, 0x6_1C, 0x20_0B, 0x20_0E, 0x20_0F, 0x20_2A, 0x20_2B, 0x20_2C, 0x20_2D, 0x20_2E, 0x20_66,
    0x20_67, 0x20_68, 0x20_69, 0xFE_FF,
]);

function unseen(text: string): boolean {
    return [...text].some((one) => /\p{Cc}/u.test(one) || hidden.has(one.codePointAt(0) ?? 0));
}

// invariant: a name is held NFC, its outer spaces removed and each inner run of spaces made one.
function tidied(raw: string): string {
    return raw
        .normalize('NFC')
        .replaceAll(/^\p{Zs}+|\p{Zs}+$/gu, '')
        .replaceAll(/\p{Zs}+/gu, ' ');
}

// invariant: the fold is the one owner of "the same name": the name tidied, lowercased with no locale. Uniqueness,
// lookup by name and the reservation all judge by it.
export function folded(raw: string): string {
    return tidied(raw).toLowerCase().normalize('NFC');
}

// invariant: a word that calls a machine, its id or its name, is 1 to mostName code points with nothing unseen.
export function called(raw: string): string {
    const length = [...raw.normalize('NFC')].length;
    if (length === 0 || length > mostName || unseen(raw)) {
        throw badName.of(raw);
    }
    return raw;
}

const anId = /^[a-z0-9][a-z0-9-]{0,62}$/u;

// invariant: a compound word, `<machine>:<path>`, and every file ssh reads, take a machine's id alone: 1 to 63
// lowercase letters, digits and dashes, a dash never first. A name never crosses there.
export function identified(raw: string): string {
    if (!anId.test(raw)) {
        throw badName.of(raw);
    }
    return raw;
}

// value: the most characters of a name an id keeps, so the number a clash adds still fits.
const idRoot = 56;

// value: the id a machine of that name is asked under: its words without their accents, in lowercase, each run of any
// other character one dash, no dash at either end, at most idRoot characters; `machine` when nothing is left.
export function idOf(name: string): string {
    const root = name
        .normalize('NFKD')
        .replaceAll(/\p{M}/gu, '')
        .toLowerCase()
        .replaceAll(/[^a-z0-9]+/gu, '-')
        .slice(0, idRoot + 1)
        .replaceAll(/^-+|-+$/gu, '')
        .slice(0, idRoot)
        .replace(/-+$/u, '');
    return root === '' ? 'machine' : root;
}

// invariant: a machine's name is the owner's words, tidied: 1 to mostName code points, nothing unseen among them. A
// name whose slug is This Mac's is the computer itself, never a machine's, and is refused in its own mode.
export function named(raw: string): string {
    const name = tidied(raw);
    const length = [...name].length;
    if (length === 0 || length > mostName || unseen(name)) {
        throw badName.of(raw);
    }
    if (computer.has(idOf(name))) {
        throw thisMacName.of(raw);
    }
    return name;
}

// invariant: an id is asked when nothing holds it, else the first of `<id>-2`, `<id>-3`… that nothing holds.
export function free(id: string, held: (one: string) => boolean): string {
    let given = id;
    for (let next = 2; held(given); next += 1) {
        given = `${id}-${String(next)}`;
    }
    return given;
}

// invariant: a derived id never equals a held id, a guest of the hypervisor (an image or a build, tart's one
// namespace), or another machine's folded name, so a word always names one machine.
export function idFor(fleet: readonly Machine[], guests: readonly string[], name: string): string {
    return free(
        idOf(name),
        (id) => guests.includes(id) || fleet.some((one) => one.id === id || folded(one.name) === id),
    );
}

// invariant: a name is taken when its fold equals another machine's id or another machine's folded name; a machine
// keeps its own in another case.
export function unheld(fleet: readonly Machine[], name: string, own: string): void {
    const fold = folded(name);
    if (fleet.some((one) => one.id !== own && (one.id === fold || folded(one.name) === fold))) {
        throw taken.of(name);
    }
}
