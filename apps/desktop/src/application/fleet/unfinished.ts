import type { JournalEntry, Machine } from './model.ts';

// value: whether a line of the Journal began the setup of a machine, or the machine itself: a part of a Machinefile is
// value: neither, nor is an act refused before it changed anything.
const begins = ({ part, result, who }: JournalEntry): boolean =>
    who === 'machines.create'
        ? result === 'done'
        : who === 'machinefile.apply' && part === 'whole' && result !== 'refused';

// invariant: a setup is left to continue only where the Journal, which outlives the engine that kept it, says that the
// invariant: last one of that machine failed, whoever asked it. A machine made again has none, and no reading of a file
// invariant: says that one was begun.
export function isUnfinished(
    lines: readonly JournalEntry[],
    { id, name }: Pick<Machine, 'id' | 'name'>,
): boolean {
    const last = lines
        .filter((one) => (one.where === id || one.where === name) && begins(one))
        .toSorted((one, other) => one.at - other.at)
        .at(-1);
    return last?.who === 'machinefile.apply' && last.result === 'failed';
}
