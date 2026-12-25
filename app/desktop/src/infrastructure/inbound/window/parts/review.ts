import { useCallback, useEffect, useRef } from 'react';

import type { Ran } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import type { Attempt, Pending } from '../../../../application/fleet/read.ts';
import { reviewed } from '../../../../application/fleet/reviewed.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import type { PageContext } from '../shell/context.tsx';
import { onceRead } from './refused.tsx';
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

// invariant: a refusal said already, in the sheet of its act, is not said again.
function saidOf(
    ran: Ran,
    {
        announce,
        refuse,
        retry,
    }: {
        readonly announce: PageContext['announce'];
        readonly refuse: Refuse | undefined;
        readonly retry: (() => void) | undefined;
    },
): void {
    const told = ran.kind === 'refused' && ran.told === true;
    if (refuse && ran.kind === 'refused' && !told) {
        refuse(ran.said, retry);
        return;
    }
    refuse?.();
    if (!told) {
        announce(ran.said);
    }
}

type Performing = Pick<PageContext, 'announce' | 'ask' | 'fleet'> & {
    readonly attempt: Attempt;
    readonly confirmed: (() => void) | undefined;
    readonly view: () => View;
};

// invariant: a press on an old list waits for the next one before anything is reviewed or asked.
async function performed(call: Call, on: Performing): Promise<Ran | undefined> {
    const refusal = await on.fleet.ready?.(call);
    if (on.attempt.signal.aborted || refusal !== undefined) {
        return on.attempt.signal.aborted ? undefined : refusal;
    }
    const act = await reviewed(call, on.view(), on.fleet, on.attempt);
    if (on.attempt.signal.aborted) {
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
    on.confirmed?.();
    return await on.fleet.run(act.call, answer);
}

// invariant: both the overlay and the machine list review the current targets before asking for approval.
export function usePerform(
    { announce, ask, begin, fleet }: Pick<PageContext, 'announce' | 'ask' | 'begin' | 'fleet'>,
    source: View | { readonly current: { readonly view: View } },
    refuse?: Refuse,
) {
    const { start } = useAttempt();
    return useCallback(
        function perform(call: Call, confirmed?: () => void): void {
            const attempt = start(() => {
                perform(call, confirmed);
            });
            const again: () => void = onceRead(
                { begin, fleet },
                () => {
                    perform(call, confirmed);
                },
                (said) => {
                    if (refuse) {
                        refuse(said, again);
                    } else {
                        announce(said);
                    }
                },
            );
            const view = (): View => ('current' in source ? source.current.view : source);
            begin(async () => {
                try {
                    const ran = await performed(call, {
                        announce,
                        ask,
                        attempt,
                        confirmed,
                        fleet,
                        view,
                    });
                    if (ran === undefined) {
                        return;
                    }
                    saidOf(ran, {
                        announce,
                        refuse,
                        retry: retried(ran, call) ? again : undefined,
                    });
                } catch (error) {
                    if (!attempt.signal.aborted) {
                        (refuse ?? announce)(
                            error instanceof Error ? error.message : String(error),
                        );
                    }
                }
            });
        },
        [start, announce, ask, begin, fleet, source, refuse],
    );
}
