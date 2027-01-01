import type { JournalEntry, Machine } from '../../../../../application/fleet/model.ts';
import { pagedOf } from '../../pages/journal/lines.ts';
import { askerIn } from '../../parts/recorded.tsx';

const LIVES = new Set(['machines.create', 'machines.delete']);

type Named = Pick<Machine, 'id' | 'name'>;

// invariant: a machine made again under the name of a deleted one did nothing of what that one did. The engine writes the
// invariant: name in these lines, which is not always the id.
function since(entries: readonly JournalEntry[], { id, name }: Named): number {
    return Math.max(
        0,
        ...entries
            .filter(
                ({ result, where, who }) =>
                    LIVES.has(who) && result === 'done' && (where === id || where === name),
            )
            .map(({ at }) => at),
    );
}

// value: the last of what a machine did or was refused, one that it asked again and again being one row; `more` says
// value: that the Journal has others. Of two machines that had its id, the creation tells them apart.
export function didOf(entries: readonly JournalEntry[], machine: Named, now: number, most: number) {
    const from = since(entries, machine);
    const own = entries.filter((one) => askerIn(one) === machine.id && one.at >= from);
    const last = own.toSorted((a, b) => b.at - a.at)[0]?.asker?.creation;
    return pagedOf(
        own.filter(({ asker }) => asker?.creation === last),
        now,
        most,
    );
}

// value: when a machine was made by another, while the Journal keeps the line of it.
export function madeAt(
    entries: readonly JournalEntry[],
    { id, maker, name }: Named & Pick<Machine, 'maker'>,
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
