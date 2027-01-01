import { useCallback, useEffect, useRef, useState } from 'react';

import { changeOf } from '../../../../../application/fleet/composed.ts';
import type {
    Composed,
    Composing,
    Edit,
    Foretold,
} from '../../../../../application/fleet/composed.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import { usePage } from '../../shell/context.tsx';

// value: the part of a file a change is made from, where its plan is then shown.
export type Area = 'base' | 'packs' | 'plugins' | 'size';

// value: one change as its person reads it, `own` when what a parent gives is copied here first.
export type Change = { readonly edit: Edit; readonly own?: true; readonly title: string };

// value: where a change stands: chosen from, read, shown, waiting for a text somebody else wrote, or being written.
// value: `moved` says that somebody wrote the file since the change was first asked.
export type Step =
    | {
          readonly answer: Foretold;
          readonly call: Call;
          readonly change: Change;
          readonly failed?: string;
          readonly kind: 'shown' | 'writing';
          readonly moved: boolean;
          readonly sum: string | undefined;
      }
    | {
          readonly change: Change;
          readonly kind: 'late' | 'reading';
          readonly moved: boolean;
          readonly sum: string | undefined;
      }
    | { readonly kind: 'choosing' };

export type Changing = {
    readonly area: Area | undefined;
    readonly ask: (area: Area, change: Change) => void;
    readonly close: () => void;
    readonly start: (area: Area) => void;
    readonly step: Step | undefined;
    readonly write: () => void;
};

type Held = { readonly area: Area; readonly step: Step };

// value: the button a change was opened from, where the focus goes back once it is closed, or its part of the page when
// value: that button is gone with its row.
function useOpener() {
    const opener = useRef<{ readonly area: Area; readonly from: Element | null }>(undefined);
    return {
        back: useCallback(() => {
            const { area, from } = opener.current ?? {};
            opener.current = undefined;
            const target =
                from?.isConnected === true
                    ? from
                    : document.querySelector(`#${area ?? ''}-part button`);
            if (target instanceof HTMLElement) {
                target.focus();
            }
        }, []),
        from: useCallback((area: Area) => {
            opener.current ??= { area, from: document.activeElement };
        }, []),
    };
}

type Given = {
    readonly composed: Composed | undefined;
    readonly composing: Composing | undefined;
    readonly renew: () => void;
};

// value: the change being made and what it would do. `turn` counts what was asked, so an answer that comes after
// value: another was asked is let go.
function useForetelling({ composed, composing, renew }: Given) {
    const { begin } = usePage();
    const [held, hold] = useState<Held>();
    const turn = useRef(0);
    const { back, from } = useOpener();
    const foretell = useCallback(
        (area: Area, change: Change, moved: boolean): void => {
            if (composed === undefined || composing === undefined) {
                return;
            }
            turn.current += 1;
            const mine = turn.current;
            const { sum } = composed;
            hold({ area, step: { change, kind: 'reading', moved, sum } });
            const call = changeOf(composed, change.edit, change.own === true);
            begin(async () => {
                const answer = await composing.foretell(call);
                if (turn.current !== mine) {
                    return;
                }
                if (answer.kind === 'meanwhile') {
                    hold({ area, step: { change, kind: 'late', moved: true, sum } });
                    renew();
                    return;
                }
                hold({ area, step: { answer, call, change, kind: 'shown', moved, sum } });
            });
        },
        [begin, composed, composing, renew],
    );
    const close = useCallback(() => {
        turn.current += 1;
        hold(undefined);
        back();
    }, [back]);
    return { close, foretell, from, hold, held, turn };
}

// value: what writes the change that is shown, held to the text its plan was read from.
function useWriting(
    { close, held, hold, turn }: ReturnType<typeof useForetelling>,
    renew: () => void,
): () => void {
    const { announce, begin, fleet } = usePage();
    return () => {
        if (held?.step.kind !== 'shown' || held.step.answer.kind !== 'foretold') {
            return;
        }
        const { area, step } = held;
        const { call, change, sum } = step;
        const mine = turn.current;
        hold({ area, step: { ...step, kind: 'writing' } });
        begin(async () => {
            const ran = await fleet.run(call, { kind: 'yes' });
            if (ran.kind !== 'refused') {
                announce(ran.said);
            }
            if (turn.current !== mine) {
                return;
            }
            if (ran.kind !== 'refused') {
                renew();
                close();
            } else if (ran.stale === true) {
                hold({ area, step: { change, kind: 'late', moved: true, sum } });
                renew();
            } else {
                hold({ area, step: { ...step, failed: ran.said, kind: 'shown' } });
            }
        });
    };
}

// invariant: one change at a time, and none is written before its plan was shown: what is written carries the sum of the
// invariant: text that plan was read from. When the text moved, nothing is written, the file is read again, and the same
// invariant: change is shown anew.
export function useChanging(given: Given): Changing {
    const { composed, renew } = given;
    const foretelling = useForetelling(given);
    const { close, foretell, from, held, hold, turn } = foretelling;
    const write = useWriting(foretelling, renew);
    useEffect(() => {
        if (
            held?.step.kind === 'late' &&
            composed !== undefined &&
            composed.sum !== held.step.sum
        ) {
            foretell(held.area, held.step.change, true);
        }
    }, [composed, foretell, held]);
    return {
        area: held?.area,
        ask: (area, change) => {
            from(area);
            foretell(area, change, false);
        },
        close,
        start: (area) => {
            from(area);
            turn.current += 1;
            hold({ area, step: { kind: 'choosing' } });
        },
        step: held?.step,
        write,
    };
}
