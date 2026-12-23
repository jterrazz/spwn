import type { Colours } from '../watched.ts';
import type { Listed } from './listed.ts';

// value: the colours a machine can be given, in the order a new window gives them. None is the amber, red or green of a
// value: state, and a colour-blind person tells any two of them apart.
const PALETTE: readonly string[] = ['--k1', '--k2', '--k3', '--k4', '--k5', '--k6'];

// value: how many machines a window remembers the colour of. The ones no longer listed longest are forgotten first.
const REMEMBERED = 64;

export type Coloured = (machines: readonly Listed[]) => ReadonlyMap<string, string>;

// value: the colour the fewest machines listed have and neither neighbour has, the first of the palette among equals.
function leastUsed(used: readonly string[], beside: readonly (string | undefined)[]): string {
    const counted = PALETTE.filter((one) => !beside.includes(one)).map((colour) => ({
        colour,
        count: used.filter((one) => one === colour).length,
    }));
    return counted.toSorted((a, b) => a.count - b.count)[0]?.colour ?? '--k1';
}

function chosen(ids: readonly string[], known: ReadonlyMap<string, string>) {
    const colours = new Map<string, string>();
    for (const id of ids) {
        const colour = known.get(id);
        if (colour !== undefined) {
            colours.set(id, colour);
        }
    }
    for (const [at, id] of ids.entries()) {
        if (!colours.has(id)) {
            const beside = [ids[at - 1], ids[at + 1]].map((one) => colours.get(one ?? ''));
            colours.set(id, leastUsed([...colours.values()], beside));
        }
    }
    return colours;
}

// invariant: a machine keeps the colour it was given, from one opening to the next: a machine made, stopped or deleted
// invariant: repaints no other, and one the list misses for a moment comes back in its own.
// invariant: only a machine with no colour yet is given one. Where the window lost what it kept, all are chosen again.
export function colouring(store?: Colours): Coloured {
    let mine: ReadonlyMap<string, string> = new Map();
    return (machines) => {
        const kept = Object.entries(store?.kept() ?? {}).filter(([, one]) => PALETTE.includes(one));
        const known = new Map([...mine, ...kept]);
        const ids = machines
            .toSorted((a, b) => Number(a.ephemeral === true) - Number(b.ephemeral === true))
            .map((one) => one.id);
        const colours = chosen(ids, known);
        if (ids.some((id) => !known.has(id))) {
            const absent = [...known].filter(([id]) => !colours.has(id));
            const room = Math.max(REMEMBERED - colours.size, 0);
            mine = new Map([
                ...absent.slice(absent.length - Math.min(room, absent.length)),
                ...colours,
            ]);
            store?.keep(Object.fromEntries(mine));
        } else {
            mine = known;
        }
        return colours;
    };
}
