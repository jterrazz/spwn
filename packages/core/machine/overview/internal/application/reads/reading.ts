// value: what one run of a read answered: what it printed, and its status.
export type Answered = { readonly output: string; readonly exit: number };

// value: a read this build holds for a check, by the check's name: the words a machine runs as the user, each a
// program and its arguments, all of them reads; the value their answers say, none when they say none; whether a value
// a file expects is one the read can meet, said with what to write otherwise; and whether the value read meets the
// one expected, at the time of the read.
export type Reading = {
    readonly asks: readonly (readonly string[])[];
    readonly value: (answers: readonly Answered[], at: Date) => string | undefined;
    readonly accepts: (want: string) => string;
    readonly meets: (have: string, want: string, at: Date) => boolean;
};

// value: a day, in milliseconds.
export const day = 86_400_000;

export function oneOf(...values: readonly string[]): Reading['accepts'] {
    return (want) => (values.includes(want) ? '' : `one of ${values.join(', ')}`);
}

export function same(have: string, want: string): boolean {
    return have === want;
}

export function shaped(shape: RegExp, says: string): Reading['accepts'] {
    return (want) => (shape.test(want) ? '' : says);
}
