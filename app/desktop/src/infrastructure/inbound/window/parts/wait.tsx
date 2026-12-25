import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactElement, ReactNode, RefObject } from 'react';

import type { Pending, Read } from '../../../../application/fleet/read.ts';
import { stamp } from '../../../../application/fleet/said.ts';
import { usePage } from '../shell/context.tsx';
import { againOf, Stale } from '../shell/stale.tsx';
import { AgedLine, DatingGiven } from './dated.tsx';
import type { Aged } from './dated.tsx';
import { Owning } from './unread.tsx';

function useWaiting(except?: readonly string[]): Pending | undefined {
    const { fleet } = usePage();
    const [waiting, setWaiting] = useState<Pending>();
    useEffect(() => fleet.waiting?.(setWaiting, except), [fleet, except]);
    return waiting;
}

export function Waiting({ except }: { readonly except?: readonly string[] }): null | ReactElement {
    const { clock } = usePage();
    return <Line said={noticesOf(useWaiting(except), clock())} />;
}

type Notice = { readonly key: string; readonly said: ReactElement };

// invariant: whatever waits, a page has one line of it: the act first, for it may be waiting for its person, and the
// invariant: rest behind a count.
function Line({ said }: { readonly said: readonly Notice[] }): null | ReactElement {
    const [open, show] = useState(false);
    const [first, ...others] = said;
    if (first === undefined) {
        return null;
    }
    return (
        <div className="notices">
            <div className="notice">
                {first.said}
                {others.length === 0 ? null : (
                    <button
                        aria-expanded={open}
                        className="lnk small t3"
                        onClick={() => {
                            show(!open);
                        }}
                        type="button"
                    >
                        {`${String(others.length)} more`}
                    </button>
                )}
            </div>
            {open
                ? others.map((one) => (
                      <div className="notice" key={one.key}>
                          {one.said}
                      </div>
                  ))
                : null}
        </div>
    );
}

// invariant: an act that waits and a read to ask again are two notices: no button that says to try again stands beside
// invariant: the words of an act that must not be repeated.
function noticesOf(read: Pending | undefined, now: number): readonly Notice[] {
    return [
        ...(read?.acting === undefined ? [] : [{ key: 'act', said: acting(read) }]),
        ...(read?.retry === undefined ? [] : [{ key: 'read', said: asking(read, now) }]),
    ];
}

function acting({ acting: words, leave }: Pending): ReactElement {
    return (
        <>
            <span role="status">{words}</span>
            {leave === undefined ? null : (
                <button className="btn sm" onClick={leave} type="button">
                    Stop waiting
                </button>
            )}
        </>
    );
}

function asking(read: Pending, now: number): ReactElement {
    const dated = read.last === undefined ? '' : ` Last read at ${stamp(read.last, now)}.`;
    return (
        <>
            <span role="status">{`${wordsOf(read)}${dated}`}</span>
            <button className="btn sm" onClick={read.retry} type="button">
                {againOf(read.acting)}
            </button>
        </>
    );
}

// invariant: a part that got no answer says it had no response itself, so the notice never says it twice.
function wordsOf(read: Pending): string {
    if (read.kind === 'unread') {
        return read.said === 'No response.'
            ? 'The engine did not answer for all of this page.'
            : `This page could not be read in full. ${read.said}`;
    }
    return read.acting === undefined
        ? 'This is taking longer than usual.'
        : 'This page is taking longer than usual to read.';
}

// value: the reads the devices are drawn from, whose one notice is the list's while it is stale.
const DEVICES = ['machines.list', 'machines.show', 'devices.list'];

// value: the calls the parts of a page say themselves, and what gives them one.
function useOwned() {
    const [owned, setOwned] = useState<readonly string[]>([]);
    const own = useCallback((call: string) => {
        setOwned((calls) => [...calls, call]);
        return () => {
            setOwned((calls) => calls.toSpliced(calls.indexOf(call), 1));
        };
    }, []);
    return [owned, own] as const;
}

// value: whether the page in view says the age of the list itself.
function useClaimed() {
    const [claims, setClaims] = useState(0);
    const claim = useCallback(() => {
        setClaims((count) => count + 1);
        return () => {
            setClaims((count) => count - 1);
        };
    }, []);
    return [claims > 0, claim] as const;
}

// invariant: every read a page waits on shares one notice, and a list that offers its retry presses the other's too, so
// invariant: an engine gone silent is one button. An act still running is said beside it.
function useNotices(refreshing: Read<unknown> | undefined, owned: readonly string[]) {
    const { clock } = usePage();
    const isListed = refreshing !== undefined;
    const except = useMemo(() => (isListed ? [...DEVICES, ...owned] : owned), [isListed, owned]);
    const other = useWaiting(except);
    const aged = useMemo((): Aged | undefined => {
        if (refreshing === undefined) {
            return undefined;
        }
        const state = refreshing.kind === 'read' ? refreshing.refresh : refreshing;
        const listed = state?.retry;
        const retry =
            listed === undefined
                ? undefined
                : () => {
                      listed();
                      other?.retry?.();
                  };
        return { again: againOf(other?.acting), read: refreshing, retry };
    }, [refreshing, other]);
    const list = aged?.read.kind === 'unread' ? [{ key: 'list', said: <Stale {...aged} /> }] : [];
    const notices = noticesOf(other, clock());
    const act = notices.filter((one) => one.key === 'act');
    const rest = notices.filter((one) => one.key === 'read' && aged?.retry === undefined);
    return { aged, said: [...act, ...list, ...rest] };
}

// invariant: the line of what waits stands in the column of its page. The page stays open to a press: an act on a machine
// invariant: waits for the list itself.
export function PageReads({
    children,
    page,
    refreshing,
}: {
    readonly children: ReactNode;
    readonly page: RefObject<HTMLDivElement | null>;
    readonly refreshing: Read<unknown> | undefined;
}): ReactElement {
    const waiting = refreshing?.kind === 'read' && refreshing.refresh?.kind !== 'unread';
    const [owned, own] = useOwned();
    const [claimed, claim] = useClaimed();
    const { aged, said } = useNotices(refreshing, owned);
    const dating = useMemo(() => ({ aged, claim }), [aged, claim]);
    return (
        <Owning value={own}>
            <DatingGiven value={dating}>
                <div aria-busy={waiting} className="pg" ref={page}>
                    <div className="in">
                        {claimed ? null : <AgedLine aged={aged} isDrawn={false} />}
                        <Line said={said} />
                        {children}
                    </div>
                </div>
            </DatingGiven>
        </Owning>
    );
}

export function Bones(): ReactElement {
    return (
        <div aria-busy="true" aria-label="Reading devices" className="skeleton" role="status">
            <div className="bones" />
            <div className="bones" />
            <div className="bones" />
        </div>
    );
}
