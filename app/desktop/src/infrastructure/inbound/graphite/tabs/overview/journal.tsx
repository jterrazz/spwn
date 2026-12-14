import { Button, Dot, Section } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { JournalEntry } from '../../../../../application/fleet/model.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import type { Served } from '../../../../../application/fleet/read.ts';
import { day, dur, hm } from '../../../../../application/fleet/said.ts';
import { useNavigation } from '../../shell/navigation.tsx';
import { ago, historyOf } from './history.ts';

function stamp(at: number, now: number): string {
    return now - at > 20 * 3_600_000 ? `${day(at)}, ${hm(at)}` : hm(at);
}

function Line({
    entry,
    now,
}: {
    readonly entry: JournalEntry;
    readonly now: number;
}): ReactElement {
    const { open } = useNavigation();
    return (
        <div className="hl">
            <time dateTime={new Date(entry.at).toISOString()} title={stamp(entry.at, now)}>
                {ago(now - entry.at, entry.at)}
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
    journal,
    now,
    place,
}: {
    readonly journal: Served<readonly JournalEntry[]> | undefined;
    readonly now: number;
    readonly place: string;
}): ReactElement {
    const { open } = useNavigation();
    const groups =
        journal === undefined || isUnserved(journal) ? undefined : historyOf(journal, place, now);
    const action = (
        <Button
            press={() => {
                open({ page: 'journal', query: { machine: place } });
            }}
            small
        >
            All in Journal
        </Button>
    );
    return (
        <Section action={action} title="Its history">
            {groups === undefined ? (
                <div className="hl">
                    <span className="t3">—</span>
                </div>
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
