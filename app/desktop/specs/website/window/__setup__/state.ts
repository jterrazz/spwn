/** A width a state is drawn at: the desktop's window, or a phone. */
export type Width = 390 | 1440;

/**
 * A part of a page that is measured: its name, where the demo draws it and where the built page does, and `words`
 * when what it says is compared too, word for word, whatever the frame's `text` decided.
 */
export type Part = readonly [name: string, reference: string, built: string, words?: 'words'];

/** A difference that was decided: the part it covers (a name, a numbered one, or `text`) and why. */
export type Decided = readonly [part: string, reason: string];

/**
 * The keys of ADR-023 asked of the confirmation a state opens: the name of its verb, the name to type when the act is
 * dangerous, and the selector found on the page once the act was carried out.
 */
export type Keys = { readonly done: string; readonly typed?: string; readonly verb: string };

/**
 * The words a layer may show, counted as the v9 proof counts them: inside `inside`, what `skip` names left out, at most
 * `most`.
 */
export type Counted = { readonly inside: string; readonly most: number; readonly skip?: string };

/** The most words a page may show: one count at every width, or one per width (UI-SPEC gives a phone its own). */
export type Budget = number | Readonly<Record<Width, number>>;

/** The most words a budget allows at a width. */
export function budgetAt(budget: Budget, width: Width): number {
    return typeof budget === 'number' ? budget : budget[width];
}

/**
 * A state of the new window measured against the demo: the lot that owns it, its id, the address of the built page
 * after `proof.html` (`#/overview`), the demo's hash route (`/overview`), the widths it is drawn at, the parts
 * measured, the controls pressed once it is drawn (a button, a menu item or an option, by name), the differences
 * decided, the most words its page may show (at each width when they differ), `built` when its reference is recorded from the built page itself rather
 * than from the demo, the layer drawn beside the frame that it measures (`over`), the words that layer may show, and the
 * keys its confirmation keeps. A state whose page draws a part of it from a later answer names that part, by its
 * selector in the built page (`awaits`), and is measured once it is drawn. `scheme` is the one its system prefers, dark
 * unless said.
 */
export type State = {
    readonly awaits?: string;
    readonly budget?: Budget;
    readonly counted?: Counted;
    readonly decided: readonly Decided[];
    readonly demo: string;
    readonly id: string;
    readonly keys?: Keys;
    readonly lot: string;
    readonly over?: string;
    readonly parts: readonly Part[];
    readonly press?: readonly string[];
    readonly route: string;
    readonly scheme?: 'light';
    readonly source?: 'built' | 'demo';
    readonly widths: readonly Width[];
};

/** What a states file exports. */
export type States = { readonly STATES: readonly State[] };

// value: the height of the frame at each width, the v9 proof's.
export const HEIGHT: Readonly<Record<Width, number>> = { 390: 844, 1440: 900 };

// value: the instant both sides are drawn at, so that every "ago" and every hour reads the same on the demo and on
// value: the built page; the fixture's clock is this one.
export const CLOCK = new Date('2026-12-13T10:00:00Z');

// value: where a page is measured from: the window's frame, the demo's `#win`, the built page's own.
export const FRAME = '.win';
