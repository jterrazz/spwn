import { wired } from './fields.ts';
import type { Init } from './fields.ts';
import { soundQuantity } from './quantity.ts';
import type { Quantity, Series } from './quantity.ts';

// value: what a tile reads: an amount, or what was said in words when no number was given.
export type Reading = Measured | Said;

export type Measured = { readonly amount: Quantity; readonly kind: 'amount' };
export type Said = {
    readonly figure?: string | undefined;
    readonly kind: 'said';
    readonly words: string;
};

export type Tile = {
    readonly line: string;
    readonly reads: null | Reading;
    readonly series?: Series | undefined;
    readonly title: string;
};

export type Brief = { readonly says: string; readonly title: string };

export function measured(given: Init<Measured, 'amount'>): Measured {
    return wired({ kind: 'amount', ...given });
}

export function said(given: Init<Said> = {}): Said {
    return wired({ kind: 'said', words: '', ...given }, ['figure']);
}

export function tile(given: Init<Tile> = {}): Tile {
    return wired({ line: '', reads: null, title: '', ...given });
}

export function brief(given: Init<Brief> = {}): Brief {
    return wired({ says: '', title: '', ...given });
}

export function soundTile(held: Tile): string {
    if (held.title === '' || held.reads === null) {
        return 'a tile has no title or reads nothing';
    }
    return held.reads.kind === 'amount' ? soundQuantity(held.reads.amount) : '';
}
