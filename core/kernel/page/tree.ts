import type { Block } from './block.ts';
import type { Button } from './button.ts';
import type { Stamp } from './cards.ts';
import { wired } from './fields.ts';
import type { Init } from './fields.ts';
import type { Quantity } from './quantity.ts';

// value: what waits on a row of a tree: how much, and whether it waits for the owner.
export type Waits = { readonly amount: Quantity; readonly urgent: boolean };

// value: one row of a tree of files: the id a press sends, how deep it is (a source at 0, a folder at 1, a file at
// 2), its label and the small words beside it, the page it opens, whether a folder is unfolded, whether it is the
// current one, and what waits on it. A row that says whether it is unfolded is a folder, at any depth.
export type Twig = {
    readonly current: boolean;
    readonly deep: number;
    readonly id: string;
    readonly label: string;
    readonly note?: undefined | Waits;
    readonly page?: string | undefined;
    readonly small?: string | undefined;
    readonly unfolded?: boolean | undefined;
};

// value: what stands beside a tree: the thing open in it, with a head of its own over its own blocks; a panel with no
// label has no head, and its blocks stand alone.
export type Panel = {
    readonly actions: readonly Button[];
    readonly badge?: Stamp | undefined;
    readonly blocks: readonly Block[];
    readonly label: string;
    readonly mark: string;
    readonly says: string;
};

export type Sought = { readonly label: string; readonly text: string };

export type Browser = {
    readonly beside: Panel;
    readonly kind: 'browser';
    readonly none: string;
    readonly rows: readonly Twig[];
    readonly sought: Sought;
};

export function waits(given: Init<Waits, 'amount'>): Waits {
    return wired({ urgent: false, ...given });
}

export function twig(given: Init<Twig> = {}): Twig {
    return wired({ current: false, deep: 0, id: '', label: '', ...given }, ['page', 'small']);
}

export function panel(given: Init<Panel> = {}): Panel {
    return wired({ actions: [], blocks: [], label: '', mark: '', says: '', ...given });
}

export function sought(given: Init<Sought> = {}): Sought {
    return wired({ label: '', text: '', ...given });
}

export function browser(given: Init<Browser> = {}): Browser {
    return wired({
        beside: panel(),
        kind: 'browser',
        none: '',
        rows: [],
        sought: sought(),
        ...given,
    });
}

export function soundTwig(row: Twig): string {
    return row.id === '' || row.label === '' || row.deep < 0 || row.deep > 2
        ? 'a row of a tree has no id, no label, or is deeper than a file'
        : '';
}
