import { useCallback, useEffect, useRef, useState } from 'react';

import { changeOf } from '../../../../../application/fleet/composed.ts';
import type {
    Composed,
    Composing,
    Edit,
    Foretold,
} from '../../../../../application/fleet/composed.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import type { Read } from '../../../../../application/fleet/read.ts';
import { usePage } from '../../shell/context.tsx';

// value: the part of a file a change is made from, where its plan is then shown.
export type Area = 'base' | 'packs' | 'plugins' | 'size';

// value: one change as its person reads it, `own` when what a parent gives is copied here first.
export type Change = { readonly edit: Edit; readonly own?: true; readonly title: string };

// value: where a change stands: chosen from, read, shown, waiting for a text somebody else wrote, ended with
// value: no such text, or being written.
// value: `moved` says that somebody wrote the file since the change was first asked, and `read` is the file as the page
// value: held it then.
export type Step =
    | {
          readonly answer: Foretold;
          readonly call: Call;
          readonly change: Change;
          readonly failed?: string;
          readonly kind: 'shown' | 'writing';
          readonly moved: boolean;
          readonly read: Read<Composed>;
      }
    | {
          readonly answer: Foretold;
          readonly change: Change;
          readonly kind: 'ended';
          readonly moved: boolean;
      }
    | {
          readonly change: Change;
          readonly kind: 'late' | 'reading';
          readonly moved: boolean;
          readonly read: Read<Composed>;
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
    readonly composing: Composing | undefined;
    readonly read: Read<Composed>;
    readonly renew: () => void;
};

// value: how many texts in a row a change is asked again for before its person is told to come back to it.
const MOST = 3;

const refused = (said: string): Foretold => ({ kind: 'refused', said });

// invariant: a change that waits for a file read again always ends its wait: it is asked again of the text that came,
// invariant: the same one as before included, or says why no text did. Nothing is said while that read is on its way.
export function resumed(
    before: Read<Composed>,
    now: Read<Composed>,
    times: number,
): 'again' | Foretold | undefined {
    const ended = now.kind === 'read' && now.kept ? now.refresh : now;
    if (now === before || ended === undefined || ended.kind === 'waiting') {
        return undefined;
    }
    if (ended.kind === 'unread') {
        return refused(`This file could not be read again: ${ended.said}. Nothing was written.`);
    }
    return times < MOST
        ? 'again'
        : refused('This file keeps changing. Nothing was written. Try again in a moment.');
}

// value: the change being made and what it would do. `turn` counts what was asked, so an answer that comes after
// value: another was asked is let go.
function useForetelling({ composing, read, renew }: Given) {
    const { begin } = usePage();
    const [held, hold] = useState<Held>();
    const turn = useRef(0);
    const late = useRef(0);
    const { back, from } = useOpener();
    const foretell = useCallback(
        (area: Area, change: Change, moved: boolean): void => {
            if (read.kind !== 'read' || composing === undefined) {
                return;
            }
            turn.current += 1;
            late.current = moved ? late.current : 0;
            const mine = turn.current;
            hold({ area, step: { change, kind: 'reading', moved, read } });
            const call = changeOf(read.value, change.edit, change.own === true);
            begin(async () => {
                const answer = await composing.foretell(call);
                if (turn.current !== mine) {
                    return;
                }
                if (answer.kind === 'meanwhile') {
                    late.current += 1;
                    hold({ area, step: { change, kind: 'late', moved: true, read } });
                    renew();
                    return;
                }
                hold({ area, step: { answer, call, change, kind: 'shown', moved, read } });
            });
        },
        [begin, composing, read, renew],
    );
    const close = useCallback(() => {
        turn.current += 1;
        hold(undefined);
        back();
    }, [back]);
    return { close, foretell, from, hold, held, late, turn };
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
        const { call, change, read } = step;
        const mine = turn.current;
        hold({ area, step: { ...step, kind: 'writing' } });
        begin(async () => {
            const ran = await fleet.run(call, { kind: 'yes' });
            const left = turn.current !== mine;
            // invariant: a writing its person stopped looking at still says how it ended, refused or not.
            if (left || ran.kind !== 'refused') {
                announce(ran.said);
            }
            if (left) {
                return;
            }
            if (ran.kind !== 'refused') {
                renew();
                close();
            } else if (ran.stale === true) {
                hold({ area, step: { change, kind: 'late', moved: true, read } });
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
    const { read, renew } = given;
    const foretelling = useForetelling(given);
    const { close, foretell, from, held, hold, late, turn } = foretelling;
    const write = useWriting(foretelling, renew);
    useEffect(() => {
        if (held?.step.kind !== 'late') {
            return;
        }
        const { area, step } = held;
        const next = resumed(step.read, read, late.current);
        if (next === 'again') {
            foretell(area, step.change, true);
        } else if (next !== undefined) {
            hold({ area, step: { answer: next, change: step.change, kind: 'ended', moved: true } });
        }
    }, [foretell, held, hold, late, read]);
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
