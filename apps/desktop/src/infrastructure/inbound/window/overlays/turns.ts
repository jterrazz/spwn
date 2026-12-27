export type Turns = {
    readonly last: (machine: string, turn: number) => boolean;
    readonly next: (machine: string) => number;
};

// invariant: a computer has one last word: its newest look, or what its owner did since. An older look may still end,
// invariant: from a page closed meanwhile, and writes nothing.
export function turnsOf(): Turns {
    const taken = new Map<string, number>();
    return {
        last: (machine, turn) => taken.get(machine) === turn,
        next: (machine) => {
            const turn = (taken.get(machine) ?? 0) + 1;
            taken.set(machine, turn);
            return turn;
        },
    };
}
