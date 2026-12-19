import { soundButton } from './button.ts';
import type { Button } from './button.ts';
import { soundAside, soundCell } from './cells.ts';
import type { Cell } from './cells.ts';
import { bracketed, firstOf, quoted, wired } from './fields.ts';
import type { Init } from './fields.ts';
import { soundTile } from './tile.ts';
import type { Brief, Tile } from './tile.ts';
import { tones } from './words.ts';
import type { Tone } from './words.ts';

export type Notice = {
    readonly action?: Button | undefined;
    readonly detail: string;
    readonly kind: 'notice';
    readonly title: string;
    readonly tone: Tone;
};

export type Briefs = {
    readonly briefs: readonly Brief[];
    readonly kind: 'briefs';
    readonly none: string;
};

export type Table = {
    readonly aside?: Cell | undefined;
    readonly columns: readonly string[];
    readonly kind: 'table';
    readonly none: string;
    readonly rows: readonly (readonly Cell[])[];
    readonly title: string;
};

export type Tiles = { readonly kind: 'tiles'; readonly tiles: readonly Tile[] };

export function notice(given: Init<Notice, 'tone'>): Notice {
    return wired({ detail: '', kind: 'notice', title: '', ...given });
}

export function briefs(given: Init<Briefs> = {}): Briefs {
    return wired({ briefs: [], kind: 'briefs', none: '', ...given });
}

export function table(given: Init<Table> = {}): Table {
    return wired({ columns: [], kind: 'table', none: '', rows: [], title: '', ...given });
}

export function tiles(given: Init<Tiles> = {}): Tiles {
    return wired({ kind: 'tiles', tiles: [], ...given });
}

export function soundNotice(held: Notice): string {
    if (held.title === '' || !tones.includes(held.tone)) {
        return `a notice has no title, or a tone that is none of ${bracketed(tones)}`;
    }
    return held.action === undefined ? '' : soundButton(held.action);
}

export function soundBriefs(held: Briefs): string {
    return held.none === '' ? 'a line of briefs does not say what it says when it holds none' : '';
}

function soundRow(held: Table, row: readonly Cell[], at: number): string {
    return row.length === held.columns.length
        ? firstOf(row.map((cell) => soundCell(cell)))
        : `row ${at + 1} of the table ${quoted(held.title)} holds ${row.length} cells for ${held.columns.length} columns`;
}

export function soundTable(held: Table): string {
    if (held.none === '' || held.columns.length === 0) {
        return 'a table has no column, or does not say what it says when it holds no row';
    }
    const said = firstOf(held.rows.map((row, at) => soundRow(held, row, at)));
    return said === '' ? soundAside(held.aside) : said;
}

export function soundTiles(held: Tiles): string {
    return firstOf(held.tiles.map((one) => soundTile(one)));
}
