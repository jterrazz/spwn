import type { JournalEntry, Machine } from '../../../../../application/fleet/model.ts';
import { pagedOf } from '../../pages/journal/lines.ts';
import { askerIn } from '../../parts/recorded.tsx';

const LIVES = new Set(['machines.create', 'machines.delete']);

// invariant: a machine made again under the name of a deleted one did nothing of what that one did.
function since(entries: readonly JournalEntry[], id: string): number {
    return Math.max(
        0,
        ...entries
            .filter(({ result, where, who }) => LIVES.has(who) && result === 'done' && where === id)
            .map(({ at }) => at),
    );
}

// value: the last of what a machine did or was refused, one that it asked again and again being one row; `more` says
// value: that the Journal has others.
export function didOf(entries: readonly JournalEntry[], id: string, now: number, most: number) {
    const from = since(entries, id);
    const own = entries.filter((one) => askerIn(one) === id && one.at >= from);
    return pagedOf(own, now, most);
}

// value: when a machine was made by another, while the Journal keeps the line of it.
export function madeAt(
    entries: readonly JournalEntry[],
    { id, maker, name }: Pick<Machine, 'id' | 'maker' | 'name'>,
): number | undefined {
    return entries
        .filter(
            ({ asker, result, where, who }) =>
                who === 'machines.create' &&
                result === 'done' &&
                asker?.creation !== undefined &&
                asker.creation === maker?.creation &&
                (where === id || where === name),
        )
        .map(({ at }) => at)
        .toSorted((a, b) => b - a)[0];
}
