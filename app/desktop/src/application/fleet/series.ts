export type Metric = 'cpu' | 'memory';

export type Span = '1h' | '6m' | '24h';

// value: a usage series: its bars, oldest first, and the top of its scale; `gaps` names the bars never measured, each
// value: holding the measure nearest before it, so that none is ever read as a zero.
export type Series = {
    readonly cores?: number;
    readonly sample?: {
        readonly at: number | undefined;
        readonly value: number | undefined;
        readonly high?: boolean;
        // value: the engine's own word on a lasting overload, and when the present run over its line began.
        readonly overloaded?: boolean;
        // value: nobody can say yet whether the load lasts: no word of the engine, and too few samples read in a row.
        readonly unjudged?: true;
        readonly since?: number;
        // value: when a figure was last read, and that figure, told when no sample is current.
        readonly read?: number;
        readonly known?: number;
        // value: the disk as last read with it, once it is no longer current.
        readonly disk?: Series['disk'];
    };
    readonly high?: readonly number[];
    readonly disk?: { readonly free: number; readonly total: number };
    readonly bars: readonly number[];
    readonly gaps?: readonly number[];
    // value: the milliseconds between two samples as the engine really takes them, when two of them are dated.
    readonly every?: number;
    readonly max: number;
};
