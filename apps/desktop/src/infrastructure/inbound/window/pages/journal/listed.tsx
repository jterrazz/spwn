import { Button } from '@spwn/components/graphite';
import { program } from '@spwn/core/extension/display';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement, RefObject } from 'react';

import type { JournalEntry } from '../../../../../application/fleet/model.ts';
import type { Query } from '../../../../../application/routes/route.ts';
import { EmptyState } from '../../parts/empty.tsx';
import { usePage } from '../../shell/context.tsx';
import { FOCUSABLE, focusHeading } from '../../shell/holding.ts';
import { Line } from './line.tsx';
import { matching, pagedOf } from './lines.ts';

// value: how many rows are drawn at once, more than the tallest window shows.
const PAGE = 40;

// invariant: older acts are drawn as their end comes near the eye. The button does the same for who does not scroll.
function Older({ more }: { readonly more: () => void }): ReactElement {
    const end = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const seen = new IntersectionObserver(
            (entries) => {
                if (entries.some((one) => one.isIntersecting)) {
                    more();
                }
            },
            { root: end.current?.closest('.pg') ?? null, rootMargin: '600px' },
        );
        if (end.current !== null) {
            seen.observe(end.current);
        }
        return () => {
            seen.disconnect();
        };
    }, [more]);
    return (
        <div className="older" ref={end}>
            <Button press={more} small weight="quiet">
                Older actions
            </Button>
        </div>
    );
}

// value: the filters taken off by a control that goes with them: the title has the focus, so the keys go on from there.
export function useFiltered(): (query: Query) => void {
    const { filter } = usePage();
    return (query) => {
        filter({ page: 'journal', query });
        focusHeading();
    };
}

function Nothing({ unmatched }: { readonly unmatched: boolean }): ReactElement {
    const { announce } = usePage();
    const filtered = useFiltered();
    return (
        <EmptyState
            command={`${program} journal`}
            docs={() => {
                announce('The docs open in your browser');
            }}
            sentence={unmatched ? 'No action matches these filters.' : 'No action yet.'}
            verb={
                unmatched ? (
                    <Button
                        press={() => {
                            filtered({});
                        }}
                        small
                    >
                        Clear the filters
                    </Button>
                ) : undefined
            }
        />
    );
}

// value: the first row drawn after `last`, or what of it takes the focus.
function rowAfter(last: Element): HTMLElement | null {
    let next = last.nextElementSibling;
    while (next !== null && !next.matches('.recorded, .hl')) {
        next = next.nextElementSibling;
    }
    const row = next instanceof HTMLElement ? next : null;
    return row?.querySelector<HTMLElement>(FOCUSABLE) ?? row;
}

// invariant: the button of the older acts goes with the last of them: the focus it had goes to the first it drew.
function useFurther(drawn: number): RefObject<Element | null> {
    const last = useRef<Element | null>(null);
    useLayoutEffect(() => {
        const from = last.current;
        last.current = null;
        if (from === null || from.parentElement?.querySelector('.older')) {
            return;
        }
        const next = rowAfter(from);
        if (next?.matches('.hl') === true) {
            next.tabIndex = -1;
        }
        next?.focus();
    }, [drawn]);
    return last;
}

// invariant: a row is the first of its acts, whatever is done again after it and whatever day it comes under: one that
// invariant: is open, or has the focus, keeps it when another act is told.
export function Lines({
    entries,
    known,
    now,
    query,
}: {
    readonly entries: readonly JournalEntry[];
    readonly known: ReadonlySet<string>;
    readonly now: number;
    readonly query: Query;
}): ReactElement {
    const [most, setMost] = useState(PAGE);
    const last = useFurther(most);
    const { days, more } = useMemo(
        () => pagedOf(entries.filter(matching(query, now)), now, most),
        [entries, most, now, query],
    );
    const further = useCallback(() => {
        last.current = document.activeElement?.closest('.older')?.previousElementSibling ?? null;
        setMost(most + PAGE);
    }, [last, most]);
    if (days.length === 0) {
        return <Nothing unmatched={entries.length > 0} />;
    }
    return (
        <>
            {days.flatMap((day) => [
                <div className="day" key={day.title}>
                    {day.title}
                </div>,
                ...day.rows.map(({ again, entry }) => {
                    const first = again.at(-1) ?? entry;
                    return (
                        <Line
                            again={again}
                            entry={entry}
                            key={`${first.at}${first.what}`}
                            known={known}
                            now={now}
                        />
                    );
                }),
            ])}
            {more ? <Older more={further} /> : null}
        </>
    );
}
