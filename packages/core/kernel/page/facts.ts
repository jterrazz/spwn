import { soundAside, soundCell } from './cells.ts';
import type { Cell } from './cells.ts';
import { bracketed, firstOf, quoted, wired } from './fields.ts';
import type { Init } from './fields.ts';
import { soundQuantity } from './quantity.ts';
import type { Quantity } from './quantity.ts';
import { tones } from './words.ts';
import type { Tone } from './words.ts';

export type Fact = { readonly label: string; readonly value: Cell | null };

export type Facts = {
    readonly facts: readonly Fact[];
    readonly kind: 'facts';
    readonly title: string;
};

// value: one share of a whole, by its label: how much it holds.
export type Share = { readonly amount: Quantity; readonly label: string };

export type Shares = {
    readonly kind: 'shares';
    readonly parts: readonly Share[];
    readonly rest: Share;
};

// value: one item of a list: its words, the tone of its dot, and what is read of it at its end, when anything is.
export type Item = {
    readonly label: string;
    readonly tone: Tone;
    readonly value?: Cell | undefined;
};

export type List = {
    readonly aside?: Cell | undefined;
    readonly items: readonly Item[];
    readonly kind: 'list';
    readonly title: string;
};

export function fact(given: Init<Fact> = {}): Fact {
    return wired({ label: '', value: null, ...given });
}

export function facts(given: Init<Facts> = {}): Facts {
    return wired({ facts: [], kind: 'facts', title: '', ...given });
}

export function share(given: Init<Share, 'amount'>): Share {
    return wired({ label: '', ...given });
}

export function shares(given: Init<Shares, 'rest'>): Shares {
    return wired({ kind: 'shares', parts: [], ...given });
}

export function item(given: Init<Item, 'tone'>): Item {
    return wired({ label: '', ...given });
}

export function list(given: Init<List> = {}): List {
    return wired({ items: [], kind: 'list', title: '', ...given });
}

function soundFact(title: string, held: Fact): string {
    if (held.label === '') {
        return `a fact of ${quoted(title)} has no label`;
    }
    return held.value === null ? 'a cell is of no kind' : soundCell(held.value);
}

export function soundFacts(held: Facts): string {
    return held.title === ''
        ? 'facts have no title'
        : firstOf(held.facts.map((one) => soundFact(held.title, one)));
}

function soundShare(held: Share): string {
    return held.label === '' ? 'a share has no label' : soundQuantity(held.amount);
}

// invariant: a whole cut in shares says the label of each share and of what is left, each in a unit of the list.
export function soundShares(held: Shares): string {
    return firstOf([...held.parts, held.rest].map((one) => soundShare(one)));
}

function soundItem(title: string, held: Item): string {
    if (held.label === '' || !tones.includes(held.tone)) {
        return `an item of ${quoted(title)} has no label, or the tone ${quoted(held.tone)}, which is none of ${bracketed(tones)}`;
    }
    return held.value === undefined ? '' : soundCell(held.value);
}

export function soundList(held: List): string {
    if (held.title === '') {
        return 'a list has no title';
    }
    const said = firstOf(held.items.map((one) => soundItem(held.title, one)));
    return said === '' ? soundAside(held.aside) : said;
}
