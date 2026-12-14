// value: the sizes a widget may take, in columns of the 12-column grid: small, medium, large.
export const SIZE = { l: 12, m: 6, s: 3 } as const;

export type Size = keyof typeof SIZE;

// value: what the grid knows of a widget: its sizes in order of preference, whether it is a figure (`figure`, half a
// value: phone's width) and whether it is a vital (vitals share a row only with vitals).
export type Sized = {
    readonly figure: boolean;
    readonly sizes: readonly Size[];
    readonly vital: boolean;
};

// value: the spans of one widget at the three widths: the window (`w`), a medium page (`wm`) and a phone (`wp`).
export type Spans = { readonly w: number; readonly wm: number; readonly wp: number };

// invariant: a row is filled whatever the widgets: spans packed in order, a row closed when the next would pass 12,
// and the last widget of a short row stretched to the edge.
export function packed(spans: readonly number[]): readonly number[] {
    const out: number[] = [];
    let used = 0;
    for (const [at, span] of spans.entries()) {
        if (used + span > 12) {
            out[at - 1] = (out[at - 1] ?? 0) + 12 - used;
            used = 0;
        }
        out.push(span);
        used += span;
    }
    if (used > 0 && used < 12) {
        out[out.length - 1] = (out.at(-1) ?? 0) + 12 - used;
    }
    return out;
}

type Placing = { at: number; readonly widget: Sized; width: number };

function rowsOf(widgets: readonly Sized[]): Placing[][] {
    const rows: Placing[][] = [];
    let row: Placing[] = [];
    let used = 0;
    for (const widget of widgets) {
        const size = SIZE[widget.sizes[0] ?? 's'];
        const last = row.at(-1);
        if (used + size > 12 || (last !== undefined && last.widget.vital !== widget.vital)) {
            rows.push(row);
            row = [];
            used = 0;
        }
        row.push({ at: 0, widget, width: size });
        used += size;
    }
    if (row.length > 0) {
        rows.push(row);
    }
    return rows;
}

function grown(row: Placing[]): void {
    let left = 12 - row.reduce((sum, one) => sum + one.width, 0);
    let grew = true;
    while (left > 0 && grew) {
        grew = false;
        for (const one of row) {
            const next = one.widget.sizes[one.at + 1];
            const more = next === undefined ? undefined : SIZE[next] - one.width;
            if (more !== undefined && more <= left) {
                left -= more;
                one.at += 1;
                one.width += more;
                grew = true;
                if (left === 0) {
                    break;
                }
            }
        }
    }
    const last = row.at(-1);
    if (left > 0 && last !== undefined) {
        last.width += left;
    }
}

// invariant: widgets fill rows in order, a vital never beside a widget that is not one; each row then grows its
// widgets through their sizes, the first first, until it is full, and its last widget takes what is left. A medium
// page gives each widget at least half a row, and a phone half to a figure and a whole row to any other.
export function spansOf(widgets: readonly Sized[]): readonly Spans[] {
    const rows = rowsOf(widgets);
    for (const row of rows) {
        grown(row);
    }
    const widths = rows.flat().map((one) => one.width);
    const medium = packed(widths.map((width) => Math.max(6, width)));
    const phone = packed(widgets.map((widget) => (widget.figure ? 6 : 12)));
    return widths.map((w, at) => ({ w, wm: medium[at] ?? 12, wp: phone[at] ?? 12 }));
}
