// value: one line of the journal; `part` is how much of its call it did: `whole`, or the names it was asked alone.
export type JournalEntry = {
    readonly call?: string;
    readonly sentence?: string;
    readonly actor?: string;
    readonly took?: number;
    readonly part?: string;
    readonly output?: string;
    readonly at: number;
    // value: ended because its owner cancelled it, which is no failure.
    readonly cancelled?: true;
    readonly duration: number;
    readonly night?: boolean;
    readonly result?: string;
    readonly rule?: number | string;
    readonly what: string;
    readonly where: string;
    readonly who: string;
};
