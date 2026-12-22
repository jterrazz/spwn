import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactElement, ReactNode, RefObject } from 'react';

import type { Pending, Read } from '../../../../application/fleet/read.ts';
import { stamp } from '../../../../application/fleet/said.ts';
import { usePage } from '../shell/context.tsx';
import { againOf, Stale } from '../shell/stale.tsx';
import { Owning } from './unread.tsx';

function useWaiting(except?: readonly string[]): Pending | undefined {
    const { fleet } = usePage();
    const [waiting, setWaiting] = useState<Pending>();
    useEffect(() => fleet.waiting?.(setWaiting, except), [fleet, except]);
    return waiting;
}

export function Waiting({
    except,
}: {
    readonly except?: readonly string[];
}): null | ReactElement {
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
const DEVICES = ['machines.watch', 'machines.show', 'devices.list'];

// invariant: a stale list has its own notice, and every other read shares one: a chart and a meter waiting on the same
// invariant: request never offer two retries. A list that offers its retry presses the other's too, so an engine gone
// invariant: silent is one button, and an act still running is said beside it.
function Refreshing({
    except,
    read,
}: {
    readonly except: readonly string[];
    readonly read: Read<unknown>;
}): ReactElement {
    const { clock } = usePage();
    const now = clock();
    const other = useWaiting(except);
    const state = read.kind === 'read' ? read.refresh : read;
    const notices = noticesOf(other, now);
    const list = {
        key: 'list',
        said: <Stale again={againOf(other?.acting)} also={other?.retry} now={now} read={read} />,
    };
    const act = notices.filter((one) => one.key === 'act');
    const rest = notices.filter((one) => one.key === 'read' && state?.retry === undefined);
    return <Line said={[...act, list, ...rest]} />;
}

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

// invariant: the line of what waits stands in the column of its page, and stays within reach while the page of a guest
// invariant: is inert, which it is only while the list is asked.
export function PageReads({
    children,
    guest,
    page,
    refreshing,
}: {
    readonly children: ReactNode;
    readonly guest: boolean;
    readonly page: RefObject<HTMLDivElement | null>;
    readonly refreshing: Read<unknown> | undefined;
}): ReactElement {
    const waiting = refreshing?.kind === 'read' && refreshing.refresh?.kind !== 'unread';
    const [owned, own] = useOwned();
    const except = useMemo(() => [...DEVICES, ...owned], [owned]);
    return (
        <Owning value={own}>
            <div aria-busy={waiting} className="pg" ref={page}>
                <div className="in">
                    {refreshing === undefined ? (
                        <Waiting except={owned} />
                    ) : (
                        <Refreshing except={except} read={refreshing} />
                    )}
                    {guest ? (
                        <div className="held" inert={waiting}>
                            {children}
                        </div>
                    ) : (
                        children
                    )}
                </div>
            </div>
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
