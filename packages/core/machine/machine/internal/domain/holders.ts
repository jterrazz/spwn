import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { noMemory } from '../../contract/modes.ts';

// value: the memory left to the Mac itself by a start nobody watches or that waits, in megabytes.
export const spared = 4096;

const tenth = 102.4;

export const gigabytes = (megabytes: number, round = Math.round): string =>
    `${String(round(megabytes / tenth) / 10)} GB`;

// value: a machine as it takes room: its id, its name and the most memory it is given, in megabytes; none unread.
export type Holder = {
    readonly id: string;
    readonly name: string;
    readonly size?: number | undefined;
};

const holds = ({ name, size = 0 }: Holder): string => `${name} holds ${gigabytes(size)}`;

// value: the machines that hold the room, the one that holds the most first, each with what it holds.
export function heldBy(holders: readonly Holder[]): string {
    return holders
        .filter((one) => (one.size ?? 0) > 0)
        .toSorted((one, other) => (other.size ?? 0) - (one.size ?? 0))
        .map(holds)
        .join(', ');
}

// invariant: a machine has room while the most memory it and the machines that hold some may take leaves the Mac what is
// asked. A size is a ceiling, so what the Mac uses at this moment is not looked at. A start is refused only on what is
// known: a memory or a size that is not read refuses nothing, and a machine alone always starts.
// value: why a machine has no room beside those that hold it now, none when it has.
export function cramped(
    memory: number | undefined,
    wanted: Holder,
    holders: readonly Holder[],
    leaves: number,
): FailureError | undefined {
    const held = holders.reduce((sum, one) => sum + (one.size ?? 0), 0);
    if (memory === undefined || wanted.size === undefined || held === 0) {
        return undefined;
    }
    const free = memory - leaves - held;
    if (wanted.size <= free) {
        return undefined;
    }
    const needs = `needs ${gigabytes(wanted.size, Math.ceil)}`;
    const left = `${gigabytes(Math.max(free, 0), Math.floor)} are free`;
    const beside = leaves > 0 ? ` beside the ${gigabytes(leaves)} kept for the Mac` : '';
    return noMemory.of(`${wanted.name}: ${needs}, ${left}${beside}; ${heldBy(holders)}`);
}
