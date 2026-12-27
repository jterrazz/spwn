import { soundButton } from './button.ts';
import type { Button } from './button.ts';
import { bracketed, quoted, wired } from './fields.ts';
import type { Init } from './fields.ts';
import { series, soundQuantity } from './quantity.ts';
import type { Quantity, Series } from './quantity.ts';
import { tones } from './words.ts';
import type { Tone } from './words.ts';

// value: one cell of a table, of a closed list.
export type Cell = Amount | Badge | Duration | Instant | Meter | Named | Pressed | Spark | Text;

export type Pressed = { readonly action: Button | null; readonly kind: 'action' };
export type Amount = { readonly amount: Quantity; readonly kind: 'amount' };
export type Meter = {
    readonly amount: Quantity;
    readonly kind: 'meter';
    readonly measure: number;
    readonly whole?: boolean | undefined;
};
export type Spark = { readonly amount: Quantity; readonly kind: 'spark'; readonly series: Series };
export type Instant = { readonly at: string; readonly kind: 'instant' };
export type Badge = { readonly kind: 'badge'; readonly text: string; readonly tone: Tone };
export type Duration = { readonly kind: 'duration'; readonly seconds: number };
export type Named = {
    readonly kind: 'named';
    readonly label: string;
    readonly mark: string;
    readonly nested: boolean;
    readonly opens?: string | undefined;
};
export type Text = { readonly kind: 'text'; readonly quiet: boolean; readonly text: string };

export function pressed(given: Init<Pressed> = {}): Pressed {
    return wired({ action: null, kind: 'action', ...given });
}

export function amount(given: Init<Amount, 'amount'>): Amount {
    return wired({ kind: 'amount', ...given });
}

export function meter(given: Init<Meter, 'amount'>): Meter {
    return wired({ kind: 'meter', measure: 0, ...given }, ['whole']);
}

export function spark(given: Init<Spark, 'amount'>): Spark {
    return wired({ kind: 'spark', series: series(), ...given });
}

export function instant(given: Init<Instant> = {}): Instant {
    return wired({ at: '', kind: 'instant', ...given });
}

export function badge(given: Init<Badge, 'tone'>): Badge {
    return wired({ kind: 'badge', text: '', ...given });
}

export function duration(given: Init<Duration> = {}): Duration {
    return wired({ kind: 'duration', seconds: 0, ...given });
}

export function named(given: Init<Named> = {}): Named {
    return wired({ kind: 'named', label: '', mark: '', nested: false, ...given }, ['opens']);
}

export function text(given: Init<Text> = {}): Text {
    return wired({ kind: 'text', quiet: false, text: '', ...given });
}

function soundBadge(held: Badge): string {
    return tones.includes(held.tone)
        ? ''
        : `a badge has the tone ${quoted(held.tone)}, which is none of ${bracketed(tones)}`;
}

export function soundCell(held: Cell): string {
    switch (held.kind) {
        case 'action': {
            return held.action === null ? 'a cell holds no action' : soundButton(held.action);
        }
        case 'amount':
        case 'meter':
        case 'spark': {
            return soundQuantity(held.amount);
        }
        case 'badge': {
            return soundBadge(held);
        }
        default: {
            return '';
        }
    }
}

// value: what a block with a title may say at its end: nothing, a badge or text.
export function soundAside(aside: Cell | undefined): string {
    if (aside === undefined || aside.kind === 'text') {
        return '';
    }
    return aside.kind === 'badge'
        ? soundBadge(aside)
        : `an aside is a ${aside.kind}: it is a badge or text`;
}
