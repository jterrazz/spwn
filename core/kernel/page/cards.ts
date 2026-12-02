import { soundButton } from './button.ts';
import { soundAside } from './cells.ts';
import type { Cell } from './cells.ts';
import { bracketed, firstOf, quoted, wired } from './fields.ts';
import type { Init } from './fields.ts';
import type { Switch } from './form.ts';
import { series } from './quantity.ts';
import type { Series } from './quantity.ts';
import type { Reading } from './tile.ts';
import { tones } from './words.ts';
import type { Tone } from './words.ts';

// value: words under a tone, where no kind is said: the state of a card, or of what is open in a browser.
export type Stamp = { readonly text: string; readonly tone: Tone };

// value: what a card shows of the thing it stands for: at rest, the state it is in since an instant and what is said
// of it; the instant of the screen it showed last, never the picture; or its series over a span of seconds. Or a
// glimpse of the page it opens, over what is said of that page: colours by the name of their token, marks by the
// name of their icon, or the sketch of a page.
export type Preview = Glyphs | Rest | Screen | Sketch | Swatches | Trend;

export type Rest = {
    readonly at: string;
    readonly kind: 'rest';
    readonly says: string;
    readonly state: string;
};
export type Screen = { readonly at: string; readonly kind: 'screen' };
export type Trend = {
    readonly kind: 'series';
    readonly measured: string;
    readonly series: Series;
    readonly span: number;
};
export type Swatches = {
    readonly colours: readonly string[];
    readonly kind: 'colours';
    readonly says: string;
};
export type Glyphs = {
    readonly kind: 'marks';
    readonly marks: readonly string[];
    readonly says: string;
};
export type Sketch = { readonly kind: 'sketch'; readonly says: string };

export type Figure = { readonly reads: null | Reading; readonly title: string };

// value: one card, a thing by its name: its mark, its label, one line said of it, its state, what it shows, a few
// figures, the page it opens, what is said at its end of where a press leads, and the switch at its end, the one a
// setting is changed with, whose press turns its thing the other way.
export type Card = {
    readonly badge?: Stamp | undefined;
    readonly figures?: readonly Figure[] | undefined;
    readonly label: string;
    readonly line: string;
    readonly mark: string;
    readonly nested: boolean;
    readonly opens?: string | undefined;
    readonly preview?: Preview | undefined;
    readonly switch?: Switch | undefined;
    readonly trailing?: string | undefined;
};

export type Cards = {
    readonly aside?: Cell | undefined;
    readonly cards: readonly Card[];
    readonly kind: 'cards';
    readonly title: string;
};

export function stamp(given: Init<Stamp, 'tone'>): Stamp {
    return wired({ text: '', ...given });
}

export function rest(given: Init<Rest> = {}): Rest {
    return wired({ at: '', kind: 'rest', says: '', state: '', ...given });
}

export function screen(given: Init<Screen> = {}): Screen {
    return wired({ at: '', kind: 'screen', ...given });
}

export function trend(given: Init<Trend> = {}): Trend {
    return wired({ kind: 'series', measured: '', series: series(), span: 0, ...given });
}

export function swatches(given: Init<Swatches> = {}): Swatches {
    return wired({ colours: [], kind: 'colours', says: '', ...given });
}

export function glyphs(given: Init<Glyphs> = {}): Glyphs {
    return wired({ kind: 'marks', marks: [], says: '', ...given });
}

export function sketch(given: Init<Sketch> = {}): Sketch {
    return wired({ kind: 'sketch', says: '', ...given });
}

export function figure(given: Init<Figure> = {}): Figure {
    return wired({ reads: null, title: '', ...given });
}

export function card(given: Init<Card> = {}): Card {
    return wired({ label: '', line: '', mark: '', nested: false, ...given }, [
        'figures',
        'opens',
        'trailing',
    ]);
}

export function cards(given: Init<Cards> = {}): Cards {
    return wired({ cards: [], kind: 'cards', title: '', ...given });
}

export function soundStamp(held: Stamp | undefined): string {
    return held === undefined || tones.includes(held.tone)
        ? ''
        : `a badge has the tone ${quoted(held.tone)}, which is none of ${bracketed(tones)}`;
}

function soundSwitch(held: Card, pressing: Switch): string {
    return pressing.press === null
        ? `the switch of the card ${quoted(held.label)} makes no press`
        : soundButton(pressing.press);
}

function soundCard(held: Card): string {
    if (held.label === '' || held.mark === '') {
        return 'a card has no label or no mark';
    }
    const switched = held.switch === undefined ? '' : soundSwitch(held, held.switch);
    const figures = (held.figures ?? []).some((one) => one.title === '' || one.reads === null);
    return firstOf([
        soundStamp(held.badge),
        switched,
        figures ? `a figure of the card ${quoted(held.label)} has no title or reads nothing` : '',
    ]);
}

export function soundCards(held: Cards): string {
    const said = firstOf(held.cards.map((one) => soundCard(one)));
    return said === '' ? soundAside(held.aside) : said;
}
