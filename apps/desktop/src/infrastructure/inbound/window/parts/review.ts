import { useCallback, useEffect, useRef } from 'react';

import { actOf } from '../../../../application/fleet/acts.ts';
import { failedOf } from '../../../../application/fleet/gateway.ts';
import type { Ran } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import type { Attempt, Pending } from '../../../../application/fleet/read.ts';
import { reviewed } from '../../../../application/fleet/reviewed.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import type { PageContext } from '../shell/context.tsx';
import { onceRead, passed } from './refused.tsx';
import type { Refuse } from './refused.tsx';

// invariant: only the current request can lead to a question. Confirmation ends the read.
// invariant: changing a selection or leaving a page has no effect on a submitted action.
export function useAttempt(report?: (read?: Pending) => void) {
    const current = useRef<AbortController | undefined>(undefined);
    const cancel = useCallback(() => {
        current.current?.abort();
        report?.();
    }, [report]);
    useEffect(() => {
        globalThis.addEventListener('hashchange', cancel);
        return () => {
            globalThis.removeEventListener('hashchange', cancel);
            current.current?.abort();
        };
    }, [cancel]);
    const start = useCallback(
        (reopen: () => void): Attempt => {
            cancel();
            const controller = new AbortController();
            current.current = controller;
            return { reopen, signal: controller.signal, ...(report ? { report } : {}) };
        },
        [cancel, report],
    );
    return { start, cancel };
}

// value: whether the same act is the way out of its refusal: on an old list, or where the engine's answer offers it.
const retried = (ran: Ran, call: Call): boolean =>
    ran.kind === 'refused' && (ran.old === true || ran.offer?.call.name === call.name);

type Performing = Pick<PageContext, 'announce' | 'ask' | 'fleet' | 'opens'> & {
    readonly attempt: Attempt;
    readonly view: () => View;
};

// invariant: a press on an old list waits for the next one before anything is reviewed or asked, its question open
// invariant: meanwhile; one left, or a page left, asks nothing.
async function performed(call: Call, on: Performing): Promise<Ran | undefined> {
    const opened = on.opens?.(actOf(call, on.view(), on.fleet.built));
    on.attempt.signal.addEventListener('abort', () => {
        opened?.close();
    });
    try {
        return await asked(call, on, opened?.signal);
    } finally {
        opened?.close();
    }
}

async function asked(call: Call, on: Performing, left?: AbortSignal): Promise<Ran | undefined> {
    const refusal = await on.fleet.ready?.(call);
    if (on.attempt.signal.aborted || refusal !== undefined) {
        return on.attempt.signal.aborted ? undefined : refusal;
    }
    const act = await reviewed(call, on.view(), on.fleet, on.attempt);
    if (on.attempt.signal.aborted || left?.aborted === true) {
        return undefined;
    }
    if (!act) {
        on.announce('Nothing to apply');
        return undefined;
    }
    const answer = await on.ask(act);
    if (!answer || !('line' in act.command)) {
        return undefined;
    }
    return await on.fleet.run(act.call, answer);
}

// value: what an act became, said where it was asked from: a refusal in place when there is one to hold it.
// invariant: a refusal said already, in the sheet of its act, is not said again.
function tell(
    ran: Ran,
    call: Call,
    {
        again,
        announce,
        refuse,
    }: Pick<PageContext, 'announce'> & {
        readonly again: () => void;
        readonly refuse: Refuse | undefined;
    },
): void {
    if (ran.kind === 'refused' && ran.told === true) {
        refuse?.();
        return;
    }
    if (refuse === undefined || !failedOf(ran)) {
        passed(ran, { announce, refuse });
        return;
    }
    // invariant: a way out that is another act is a button of the notice, which says it alone.
    if (retried(ran, call)) {
        refuse(ran.said, again, false, ran.offer?.verb);
    } else {
        refuse(ran.offer === undefined ? ran.said : undefined);
    }
}

// invariant: both the overlay and the machine list review the current targets before asking for approval. A new press
// invariant: takes the last refusal away, and `done` hears only an act that was not refused.
export function usePerform(
    {
        announce,
        ask,
        begin,
        fleet,
        opens,
    }: Pick<PageContext, 'announce' | 'ask' | 'begin' | 'fleet' | 'opens'>,
    source: View | { readonly current: { readonly view: View } },
    refuse?: Refuse,
) {
    const { start } = useAttempt();
    return useCallback(
        function perform(call: Call, done?: () => void): void {
            const attempt = start(() => {
                perform(call, done);
            });
            const again: () => void = onceRead(
                { begin, fleet },
                () => {
                    perform(call, done);
                },
                (said) => {
                    if (refuse) {
                        refuse(said, again);
                    } else {
                        announce(said);
                    }
                },
            );
            refuse?.();
            begin(async () => {
                try {
                    const ran = await performed(call, {
                        announce,
                        ask,
                        attempt,
                        fleet,
                        ...(opens === undefined ? {} : { opens }),
                        view: () => ('current' in source ? source.current.view : source),
                    });
                    if (ran === undefined) {
                        return;
                    }
                    if (ran.kind !== 'refused') {
                        done?.();
                    }
                    tell(ran, call, { again, announce, refuse });
                } catch (error) {
                    if (!attempt.signal.aborted) {
                        (refuse ?? announce)(
                            error instanceof Error ? error.message : String(error),
                        );
                    }
                }
            });
        },
        [start, announce, ask, begin, fleet, opens, source, refuse],
    );
}
