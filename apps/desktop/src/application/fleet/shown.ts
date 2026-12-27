// value: whether Spwn made a machine, as the engine can tell: nothing proves it, or another made it.
export type Proof = 'other' | 'unproved';

// value: a machine as its question showed it: the name typed, the engine's mark of it, and why it is asked again: it
// value: changed since, perhaps in its name, or nothing proves that Spwn made it, with the size
// value: of its disk when it was read.
export type Shown = {
    readonly changed?: true;
    readonly disk?: number;
    readonly doubt?: true;
    // value: the version each app was at in its row, by its name, for the question of its update.
    readonly from?: Readonly<Record<string, string>>;
    readonly mark?: string;
    readonly name: string;
    readonly renamed?: true;
    // value: the title of each app an update names, for the sentence it ends in.
    readonly titles?: Readonly<Record<string, string>>;
};
