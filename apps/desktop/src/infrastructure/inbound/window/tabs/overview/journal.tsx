import { Button, Dot, Section } from '@spwn/components/graphite';
import type { ReactElement, ReactNode } from 'react';

import type { JournalEntry } from '../../../../../application/fleet/model.ts';
import { isUnserved } from '../../../../../application/fleet/read.ts';
import type { Served } from '../../../../../application/fleet/read.ts';
import { ago, dur, stamp } from '../../../../../application/fleet/said.ts';
import { grouped } from '../../pages/journal/lines.ts';
import { Recorded } from '../../parts/recorded.tsx';
import { usePage } from '../../shell/context.tsx';
import { historyOf, isUntold } from './history.ts';
import type { Group } from './history.ts';

type Journal = Served<readonly JournalEntry[]> | undefined;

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

const servedLines = (journal: Journal): readonly JournalEntry[] =>
    journal === undefined || isUnserved(journal) ? [] : journal;

// value: the last lines of a place under their nights, or every last act of this Mac, or none while nothing is served.
function groupsOf(
    journal: Journal,
    {
        now,
        place,
        recent,
    }: { readonly now: number; readonly place: string; readonly recent: boolean },
): readonly Group[] | undefined {
    if (journal === undefined || isUnserved(journal)) {
        return undefined;
    }
    return recent
        ? grouped(journal.toSorted((a, b) => b.at - a.at).slice(0, 3), now).map((group) => ({
              entries: group.lines,
              name: group.title,
          }))
        : historyOf(journal, place, now);
}

function Lines({
    away,
    groups,
    now,
    untold,
}: {
    readonly away: boolean;
    readonly groups: readonly Group[];
    readonly now: number;
    // value: whether the Journal holds lines of a machine it does not name.
    readonly untold: boolean;
}): ReactNode {
    if (groups.length === 0) {
        return away ? null : (
            <div className="empty">
                {untold
                    ? 'Nothing under its name. The Journal has lines that name no machine.'
                    : 'Nothing yet.'}
            </div>
        );
    }
    // invariant: one flat list, so a day that starts above does not draw the rows of the others again.
    return groups.flatMap((group) => [
        <div className="day" key={group.name}>
            {group.name}
        </div>,
        ...group.entries.map((entry) => (
            <Line entry={entry} key={`${String(entry.at)}${entry.what}`} now={now} />
        )),
    ]);
}

// invariant: a history not read yet, or that no engine serves, draws nothing, never an empty history; the one of a Mac
// invariant: that is away says so first, over the lines known from before.
export function History({
    away,
    local,
    journal,
    now,
    place,
}: {
    // value: the words for the Mac that is away and holds this history, none while it answers.
    readonly away?: string | undefined;
    readonly local: boolean;
    readonly journal: Journal;
    readonly now: number;
    readonly place: string;
}): null | ReactElement {
    const { open } = usePage();
    const recent = local && servedLines(journal).some((one) => one.call !== undefined);
    const groups = groupsOf(journal, { now, place, recent });
    const untold = groups?.length === 0 && isUntold(servedLines(journal));
    const action = (
        <Button
            press={() => {
                open({ page: 'journal', query: recent || untold ? {} : { machine: place } });
            }}
            small
        >
            All in Journal
        </Button>
    );
    if (groups === undefined && away === undefined) {
        return null;
    }
    return (
        <Section action={action} title={recent ? 'Recent actions' : 'Its history'}>
            {away === undefined ? null : (
                <div className="empty">{`Not readable while ${away} is away.`}</div>
            )}
            <Lines away={away !== undefined} groups={groups ?? []} now={now} untold={untold} />
        </Section>
    );
}
