import { Button, Dot } from '@spwn/components/graphite';
import { createContext, useCallback, useContext, useLayoutEffect, useState } from 'react';
import type { ReactElement } from 'react';

import type { Ran } from '../../../../application/fleet/gateway.ts';
import { unreadAgain } from '../../../../application/fleet/read.ts';
import type { PageContext } from '../shell/context.tsx';
import { Worded } from './worded.tsx';

// value: why the last act was refused, and how to ask it again when the list it was judged on was old.
// value: `idle` is an act that had nothing left to do, which is no failure.
export type Refused = {
    readonly again: (() => void) | undefined;
    // value: the page already says it in its header.
    readonly carried?: boolean;
    readonly idle?: boolean;
    readonly said: string;
    // value: what the way out is called, when it is more than the same act again.
    readonly verb?: string | undefined;
};

export type Refuse = (said?: string, again?: () => void, carried?: boolean, verb?: string) => void;

// invariant: a refusal belongs to the place it was asked from, and the next act that passes takes it away.
export function useRefused(place = ''): {
    readonly refuse: Refuse;
    readonly refused: Refused | undefined;
} {
    const [last, setLast] = useState<Refused & { readonly place: string }>();
    const refuse = useCallback<Refuse>(
        (said, again, carried, verb) => {
            setLast(
                said === undefined
                    ? undefined
                    : { again, carried: carried === true, place, said, verb },
            );
        },
        [place],
    );
    return { refuse, refused: last?.place === place ? last : undefined };
}

// value: what an act that did not fail became, said once: not again when its sheet or its notice said it.
export function passed(
    ran: Ran,
    { announce, refuse }: Pick<PageContext, 'announce'> & { readonly refuse?: Refuse | undefined },
): void {
    refuse?.();
    if (ran.kind === 'done' || ran.told !== true) {
        announce(ran.said);
    }
}

// invariant: an act refused on an old list is asked again only once the list was read again, and says so when it was not.
export function onceRead(
    { begin, fleet }: Pick<PageContext, 'begin' | 'fleet'>,
    act: () => void,
    refuse: (said: string) => void,
): () => void {
    return () => {
        begin(async () => {
            if ((await fleet.fresh?.()) === false) {
                refuse(unreadAgain('machines', 'was done'));
            } else {
                act();
            }
        });
    };
}

// value: takes back the window's own notice of a result, for the page that says it in place.
export const Withdrawing = createContext<(said: string) => void>(() => undefined);

// invariant: a refusal is said once: where the act was asked from, and not again in the corner of the window.
export function Refusal({
    refused,
}: {
    readonly refused: Refused | undefined;
}): null | ReactElement {
    const withdraw = useContext(Withdrawing);
    useLayoutEffect(() => {
        if (refused !== undefined) {
            withdraw(refused.said);
        }
    }, [refused, withdraw]);
    if (refused === undefined || refused.carried === true) {
        return null;
    }
    return (
        <p className="refusal" role="alert">
            <span className="told">
                <Dot tone={refused.idle === true ? 'off' : 'bad'} />
                <span className="said">
                    <Worded said={refused.said} />
                </span>
            </span>
            {refused.again === undefined ? null : (
                <Button press={refused.again} small>
                    {refused.verb ?? 'Try again'}
                </Button>
            )}
        </p>
    );
}
