import type { Fleet } from '../../../../application/fleet/gateway.ts';
import { plainName } from '../../../../application/fleet/leftalone.ts';
import type { Call, JournalEntry, Operation } from '../../../../application/fleet/model.ts';
import { servedOf, UNSERVED } from '../../../../application/fleet/read.ts';
import { UPDATE } from '../../../../application/fleet/updated.ts';
import { list } from '../../../../application/fleet/viewed.ts';
import type { Operation as Told } from '../../../../application/operations/state.ts';
import { operationOf } from './documents.ts';
import { seatOf } from './placed.ts';
import type { Known } from './placed.ts';

// value: how many past runs make a usual time, and how many of the last ones it is taken from.
const ENOUGH = 3;
const RECENT = 9;

// value: what makes an act do a part of its work, which only the name of that part tells the length of.
const PARTS = ['keep', 'machinefile', 'only', 'remove'];

// value: the acts whose runs say in the journal how much of it they did, and the word of a run of all of it.
const APPLY = 'machinefile.apply';
const PARTED = new Set([APPLY, UPDATE]);
const WHOLE = 'whole';

// value: a part by its apps, whichever of its two names each is given.
const apps = (part = ''): string => part.split(',').map(plainName).toSorted().join(',');

// value: the acts after which a machine is another one under the same name.
const REMADE = new Set(['machines.create', 'machines.delete']);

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
// invariant: journal last read holds them, since that machine was last made. An apply or an update is timed by its like
// invariant: alone: the whole, or the same `part`, and a run that does not say which teaches nothing. Under three, nothing is said.
export function usualOf(
    lines: readonly JournalEntry[],
    known: Known,
    call: Call,
    part: string = WHOLE,
): number | undefined {
    const seat = seatOf(call.name);
    const places = seat === undefined ? [] : list(call, seat);
    const [place] = places;
    if (place === undefined || places.length > 1 || PARTS.some((key) => key in call.inputs)) {
        return;
    }
    const names = namesOf(known, place);
    const here = lines.filter((one) => one.result === 'done' && names.includes(one.where));
    const remade = here.filter((one) => REMADE.has(one.call ?? '') && one.call !== call.name);
    const made = Math.max(...remade.map((one) => one.at), Number.NEGATIVE_INFINITY);
    const runs = here
        .filter((one) => one.call === call.name && one.at >= made)
        .filter((one) => !PARTED.has(call.name) || apps(one.part) === apps(part))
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
        usual: (call, part) => usualOf(lines, known, call, part) ?? UNSERVED,
    };
}

// value: an operation with the act it runs, on the machine the engine names. An apply that does not say how much it does
// value: names no act, so no time is said of it.
export function runningOf(told: Told): Operation {
    const seat = seatOf(told.call);
    const asked = seat === undefined ? {} : { [seat]: told.target.name };
    const part = told.part === undefined ? {} : { part: told.part };
    return told.call === APPLY && told.part === undefined
        ? operationOf(told)
        : { ...operationOf(told), ...part, asked: { inputs: asked, name: told.call } };
}
