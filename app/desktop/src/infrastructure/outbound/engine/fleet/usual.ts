import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Call, JournalEntry, Operation } from '../../../../application/fleet/model.ts';
import { servedOf, UNSERVED } from '../../../../application/fleet/read.ts';
import { list } from '../../../../application/fleet/viewed.ts';
import type { Operation as Told } from '../../../../application/operations/state.ts';
import { operationOf } from './documents.ts';
import { seatOf } from './placed.ts';
import type { Known } from './placed.ts';

// value: how many past runs make a usual time, and how many of the last ones it is taken from.
const ENOUGH = 3;
const RECENT = 9;

// value: what makes an act do a part of its work: the journal keeps no input, so no past run tells how long a part is.
const PARTS = ['keep', 'machinefile', 'only', 'remove'];

function namesOf(known: Known, place: string): readonly string[] {
    const here = known.devices?.find((one) => one.local);
    if (here === undefined) {
        return [];
    }
    const own = [here.id, here.name, 'This Mac', 'this-mac'];
    if (own.includes(place)) {
        return own;
    }
    const found = (servedOf(here.machines) ?? []).find(
        (one) => one.id === place || one.name === place,
    );
    return found === undefined ? [] : [found.id, found.name];
}

function middleOf(runs: readonly number[]): number | undefined {
    const sorted = runs.toSorted((one, other) => one - other);
    return sorted[Math.floor((sorted.length - 1) / 2)];
}

// invariant: a usual time is the middle one of the last runs of that act on that one machine that ended well, as the
// invariant: journal last read holds them. Under three of them, or for a part of an act, nothing is said.
export function usualOf(
    lines: readonly JournalEntry[],
    known: Known,
    call: Call,
): number | undefined {
    const seat = seatOf(call.name);
    const places = seat === undefined ? [] : list(call, seat);
    const [place] = places;
    if (place === undefined || places.length > 1 || PARTS.some((part) => part in call.inputs)) {
        return;
    }
    const names = namesOf(known, place);
    const runs = lines
        .filter((one) => one.call === call.name && one.result === 'done')
        .filter((one) => names.includes(one.where))
        .toSorted((one, other) => one.at - other.at)
        .flatMap(({ took }) => (took === undefined || took <= 0 ? [] : [took]));
    return runs.length < ENOUGH ? undefined : middleOf(runs.slice(-RECENT));
}

// invariant: nobody asks the journal for a usual time: it is said from the journal a page last read.
export function timedBy(journal: Fleet['journal'], known: Known): Pick<Fleet, 'journal' | 'usual'> {
    let lines: readonly JournalEntry[] = [];
    return {
        journal: (heard) =>
            journal((read) => {
                lines = read.kind === 'read' ? (servedOf(read.value) ?? []) : lines;
                heard(read);
            }),
        usual: (call) => usualOf(lines, known, call) ?? UNSERVED,
    };
}

// value: an operation with the act it runs, on the machine the engine names.
export function runningOf(told: Told): Operation {
    const seat = seatOf(told.call);
    const asked = seat === undefined ? {} : { [seat]: told.target.name };
    return { ...operationOf(told), asked: { inputs: asked, name: told.call } };
}
