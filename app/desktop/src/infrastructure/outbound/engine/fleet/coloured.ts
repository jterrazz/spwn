import type { Listed } from './listed.ts';

// invariant: two colours of one pair are the ones a colour-blind person can take for each other, so machines that
// invariant: follow each other are never drawn from the same pair.
const PAIRS = [
    ['--k1', '--k3'],
    ['--k2', '--k4'],
] as const;

// value: a number a name always gives, so a machine keeps its colour from one opening to the next.
function numberOf(id: string): number {
    let number = 7;
    for (const byte of new TextEncoder().encode(id)) {
        number = (number * 31 + byte) % 1_000_003;
    }
    return number;
}

// invariant: every machine has a colour, running or not, so starting one repaints no other. The throwaways come after
// invariant: those that are kept, so making one repaints none of them. Four machines have four colours.
export function coloursOf(machines: readonly Listed[]): ReadonlyMap<string, string> {
    const colours = new Map<string, string>();
    const uses = new Map<string, number>();
    let last: number | undefined;
    for (const { id } of machines.toSorted(
        (a, b) => Number(a.ephemeral === true) - Number(b.ephemeral === true),
    )) {
        const number = numberOf(id);
        const pair = last === undefined ? number % 2 : 1 - last;
        const [one, other] = PAIRS[pair === 0 ? 0 : 1];
        const [used, unused] = [uses.get(one) ?? 0, uses.get(other) ?? 0];
        const first = used === unused ? number % 4 < 2 : used < unused;
        const colour = first ? one : other;
        colours.set(id, colour);
        uses.set(colour, (uses.get(colour) ?? 0) + 1);
        last = pair;
    }
    return colours;
}
