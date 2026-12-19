import { badName, taken, thisMacName } from '../../contract/modes.ts';
import type { Machine } from './machine.ts';

// value: the most code points a machine's name holds, once it is NFC.
export const mostName = 64;

// value: the slugs of the computer itself: a name whose id would be one of them is This Mac's, never a machine's.
const computer = new Set(['this-mac', 'thismac']);

// value: what a name never holds: a control character, a line or paragraph separator, or any format character (the
// bidi controls, the zero-width ones, the soft hyphen, the byte order mark), each of which can hide or disguise what
// the name says.
const hidden = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;

function unseen(text: string): boolean {
    return hidden.test(text);
}

function points(text: string): number {
    return text.match(/./gsu)?.length ?? 0;
}

// invariant: a name is held NFC, its outer spaces removed and each inner run of spaces made one.
function tidied(raw: string): string {
    return raw
        .normalize('NFC')
        .replaceAll(/^\p{Zs}+|\p{Zs}+$/gu, '')
        .replaceAll(/\p{Zs}+/gu, ' ');
}

// invariant: "the same name" is the fold alone: the name tidied, then lowercased with no locale.
export function folded(raw: string): string {
    return tidied(raw).toLowerCase().normalize('NFC');
}

// invariant: a word whose slug is This Mac's names the computer itself, never a machine.
export function computerCalled(raw: string): boolean {
    return computer.has(idOf(tidied(raw)));
}

// invariant: a word that calls a machine, its id or its name, is 1 to mostName code points with nothing unseen.
export function called(raw: string): string {
    const length = points(raw.normalize('NFC'));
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
    const judged = computerNamed(raw);
    if ('name' in judged) {
        return judged.name;
    }
    throw judged.refused === 'form' ? badName.of(raw) : thisMacName.of(raw);
}

// value: what a computer's name was judged: the owner's words tidied, or refused for their form or for being This
// value: Mac's own word, one cause each.
export type Judged = { readonly name: string } | { readonly refused: 'form' | 'this-mac' };

// invariant: the name of a computer is judged as a machine's is: the owner's words tidied, or refused where a
// invariant: machine's name would be, saying which of the two causes (plan amendment 193 (3), GUIDE-FIX finding 5).
export function computerNamed(raw: string): Judged {
    const name = tidied(raw);
    const length = points(name);
    if (length === 0 || length > mostName || unseen(name)) {
        return { refused: 'form' };
    }
    return computer.has(idOf(name)) ? { refused: 'this-mac' } : { name };
}

// invariant: an id is asked when nothing holds it, else the first of `<id>-2`, `<id>-3`… that nothing holds.
export function free(id: string, held: (one: string) => boolean): string {
    let given = id;
    for (let next = 2; held(given); next += 1) {
        given = `${id}-${String(next)}`;
    }
    return given;
}

// value: what a word is judged against: each machine, or each record, by its id and its name.
export type Named = Pick<Machine, 'id' | 'name'>;

// invariant: resolve a current guest name first, then its stable id, with the same fold for stored and live guests.
export function guestNamed<T extends Named>(fleet: readonly T[], wanted: string): T | undefined {
    const fold = folded(wanted);
    return fleet.find((one) => folded(one.name) === fold) ?? fleet.find((one) => one.id === fold);
}

// invariant: an id is held when a guest of the hypervisor holds it (an image or a build, tart's one namespace), or a
// machine holds it as its id or as its folded name, so a word always names one machine.
export function holding(
    held: readonly Named[],
    guests: readonly string[],
): (id: string) => boolean {
    return (id) =>
        guests.includes(id) || held.some((one) => one.id === id || folded(one.name) === id);
}

export function idFor(held: readonly Named[], guests: readonly string[], name: string): string {
    return free(idOf(name), holding(held, guests));
}

// invariant: a name is taken when its fold equals another machine's id or another machine's folded name; a machine
// keeps its own in another case.
export function unheld(fleet: readonly Named[], name: string, own: string): void {
    const fold = folded(name);
    if (fleet.some((one) => one.id !== own && (one.id === fold || folded(one.name) === fold))) {
        throw taken.of(name);
    }
}
