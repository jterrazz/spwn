import type { Action, Cell, Tile, Tone } from '../../../application/page/document.ts';

// value: how the reference draws a series it has no reading for: a number walked from a seed, each point between 16
// value: and 96 out of a hundred. The demo world holds the same seeds, so its bars are the reference's own.
const WALK = { add: 17, floor: 16, modulo: 101, scale: 0.8, times: 73 } as const;

/** The series of a seed, `points` long, as the reference draws it. */
export function series(seed: number, points: number): number[] {
    const walked: number[] = [];
    let at = seed;
    for (let place = 0; place < points; place += 1) {
        at = (at * WALK.times + WALK.add) % WALK.modulo;
        walked.push(WALK.floor + Math.round(at * WALK.scale));
    }
    return walked;
}

// value: the points of a tile's series, and of the short one a row holds.
const LONG = 24;
const SHORT = 12;

/** The page an entry of a space opens, from its label. */
export function paged(space: string, label: string): string {
    return `${space}/${label.toLowerCase()}`;
}

/** A button, by its label and the intent it hands back. */
export function act(label: string, intent: string, weight: Action['weight'] = 'plain'): Action {
    return { intent, label, weight };
}

/** A Mac or anything known by an icon, and the page its row opens when it has one. */
export function marked(mark: string, label: string, opens?: string): Cell {
    return { kind: 'named', label, mark, nested: false, ...(opens === undefined ? {} : { opens }) };
}

/** A machine, known by its colour, and the page its row opens when it has one. */
export function dotted(colour: string, label: string, opens?: string): Cell {
    return {
        kind: 'named',
        label,
        mark: colour,
        nested: true,
        ...(opens === undefined ? {} : { opens }),
    };
}

/** Words said beside what matters. */
export function quiet(text: string): Cell {
    return { kind: 'text', quiet: true, text };
}

/** Words that matter. */
export function plain(text: string): Cell {
    return { kind: 'text', quiet: false, text };
}

/** Words under a tone. */
export function badge(tone: Tone, text: string): Cell {
    return { kind: 'badge', text, tone };
}

/** A short series beside its last figure. */
export function spark(seed: number, colour: string, text: string): Cell {
    return { colour, kind: 'spark', series: series(seed, SHORT), text };
}

/** A share of a whole beside its figure. */
export function meter(share: number, colour: string, text: string): Cell {
    return { colour, kind: 'meter', share, text };
}

/** A small button at the end of a row. */
export function pressed(label: string, intent: string, weight: Action['weight'] = 'plain'): Cell {
    return { action: act(label, intent, weight), kind: 'action' };
}

/** A tile: its title, its figure and unit, and the seed and colour of its series when it draws one. */
export function tile(
    title: string,
    figure: string,
    unit: string,
    drawn?: { readonly colour: string; readonly seed: number },
): Tile {
    return {
        figure,
        line: '',
        series: drawn === undefined ? undefined : series(drawn.seed, LONG),
        title,
        unit,
        ...(drawn === undefined ? {} : { colour: drawn.colour }),
    };
}
