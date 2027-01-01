import type { Tone } from '@spwn/components/graphite';

import { nested } from '../../../../application/fleet/family.ts';
import type { TreeMachine } from './view.ts';

// value: a machine as the side bar draws it: `hidden` counts those folded under it, and `asks` is the mark of one of
// value: them that needs the owner.
export type Shown = {
    readonly asks?: Tone;
    readonly depth: number;
    readonly folded: boolean;
    readonly hidden: number;
    readonly item: TreeMachine;
    readonly made: number;
};

const ASKING = ['bad', 'warn'] as const;

// invariant: a folded machine has the mark of the worst one under it that needs its owner, however deep it is.
export function shownOf(
    machines: readonly TreeMachine[],
    folds: Readonly<Record<string, boolean>>,
): readonly Shown[] {
    const every = nested(machines);
    return every
        .filter(({ above }) => !above.some((id) => folds[id] === true))
        .map(({ above, item, made }) => {
            const folded = made > 0 && folds[item.id] === true;
            const under = folded ? every.filter((one) => one.above.includes(item.id)) : [];
            const asks = ASKING.find((tone) =>
                [item, ...under.map((one) => one.item)].some((one) => one.tone === tone),
            );
            return {
                ...(asks === undefined || asks === item.tone || !folded ? {} : { asks }),
                depth: above.length,
                folded,
                hidden: under.length,
                item,
                made,
            };
        });
}
