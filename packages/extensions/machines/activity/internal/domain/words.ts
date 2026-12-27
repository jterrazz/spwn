const whole = /^[+-]?\d+$/u;
const biggest = 2n ** 63n - 1n;

// value: the words of a line, each run of blanks between them one.
export function fields(line: string): string[] {
    return line.split(/\s+/u).filter((word) => word !== '');
}

// invariant: a whole number is written as Go's `ParseInt` reads one in base 10, and fits the 64 bits it is read in.
export function integer(said: string): number | undefined {
    if (!whole.test(said)) {
        return undefined;
    }
    const held = BigInt(said);
    return held > biggest || held < -biggest - 1n ? undefined : Number(held);
}

export function sum(counts: Iterable<number>): number {
    let total = 0;
    for (const count of counts) {
        total += count;
    }
    return total;
}
