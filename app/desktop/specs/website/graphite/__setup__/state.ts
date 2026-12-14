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
 * A state of the new window measured against the demo: the lot that owns it, its id, the address of the built page
 * after `graphite.html` (`#/overview`), the demo's hash route (`/overview`), the widths it is drawn at, the parts
 * measured, the buttons pressed once it is drawn, the differences decided, the most words its page may show, and
 * `built` when its reference is recorded from the built page itself rather than from the demo.
 */
export type State = {
    readonly budget?: number;
    readonly decided: readonly Decided[];
    readonly demo: string;
    readonly id: string;
    readonly lot: string;
    readonly parts: readonly Part[];
    readonly press?: readonly string[];
    readonly route: string;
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
