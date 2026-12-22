import { Button, Dot, Section } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { JournalEntry } from '../../../../../application/fleet/model.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import type { Served } from '../../../../../application/fleet/read.ts';
import { ago, dur, stamp } from '../../../../../application/fleet/said.ts';
import { grouped } from '../../pages/journal/lines.ts';
import { Recorded } from '../../parts/recorded.tsx';
import { usePage } from '../../shell/context.tsx';
import { historyOf } from './history.ts';

function Line({
    entry,
    now,
}: {
    readonly entry: JournalEntry;
    readonly now: number;
}): ReactElement {
    const { open } = usePage();
    if (entry.call !== undefined) {
        return <Recorded entry={entry} now={now} />;
    }
    return (
        <div className="hl">
            <time dateTime={new Date(entry.at).toISOString()} title={stamp(entry.at, now)}>
                {ago(now - entry.at, now)}
            </time>
            <span className="who">{entry.who}</span>
            <span className="what">
                {entry.result === 'retried' ? <Dot tone="warn" /> : null}
                <span>{entry.what}</span>
                <button
                    className="nbtn"
                    onClick={() => {
                        open({ machine: entry.where, page: 'machine', tab: 'overview' });
                    }}
                    type="button"
                >
                    <span className="nm">{`· ${entry.where}`}</span>
                </button>
            </span>
            <span className="du">{dur(entry.duration)}</span>
        </div>
    );
}

// invariant: a journal the source does not serve draws a dash, never an empty history.
export function History({
    local,
    journal,
    now,
    place,
}: {
    readonly local: boolean;
    readonly journal: Served<readonly JournalEntry[]> | undefined;
    readonly now: number;
    readonly place: string;
}): ReactElement {
    const { open } = usePage();
    const recent =
        journal !== undefined &&
        !isUnserved(journal) &&
        local &&
        journal.some((one) => one.call !== undefined);
    const groups = recent
        ? grouped(journal.toSorted((a, b) => b.at - a.at).slice(0, 3), now).map((group) => ({
              entries: group.lines,
              name: group.title,
          }))
        : journal === undefined || isUnserved(journal)
          ? undefined
          : historyOf(journal, place, now);
    const action = (
        <Button
            press={() => {
                open({ page: 'journal', query: recent ? {} : { machine: place } });
            }}
            small
        >
            All in Journal
        </Button>
    );
    return (
        <Section action={action} title={recent ? 'Recent actions' : 'Its history'}>
            {groups === undefined ? (
                <div className="empty">The history of this place is not read yet.</div>
            ) : groups.length === 0 ? (
                <div className="empty">Nothing yet.</div>
            ) : (
                groups.map((group) => [
                    <div className="day" key={group.name}>
                        {group.name}
                    </div>,
                    ...group.entries.map((entry) => (
                        <Line entry={entry} key={`${String(entry.at)}${entry.what}`} now={now} />
                    )),
                ])
            )}
        </Section>
    );
}
