import { Dot } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { JournalEntry } from '../../../../../application/fleet/model.ts';
import { ago, dur, stamp } from '../../../../../application/fleet/said.ts';
import { Dots } from '../../parts/dots.tsx';
import { Recorded } from '../../parts/recorded.tsx';
import { usePage } from '../../shell/context.tsx';

function Where({
    known,
    name,
}: {
    readonly known: ReadonlySet<string>;
    readonly name: string;
}): ReactElement {
    const { open } = usePage();
    return known.has(name) ? (
        <button
            className="nbtn"
            onClick={() => {
                open({ machine: name, page: 'machine', tab: 'overview' });
            }}
            type="button"
        >
            <span className="nm">{name}</span>
        </button>
    ) : (
        <span className="t3">{name}</span>
    );
}

export function Line({
    again,
    entry,
    known,
    now,
}: {
    readonly again: readonly JournalEntry[];
    readonly entry: JournalEntry;
    readonly known: ReadonlySet<string>;
    readonly now: number;
}): ReactElement {
    if (entry.call !== undefined) {
        return <Recorded again={again} entry={entry} now={now} />;
    }
    return (
        <div className="hl">
            <time dateTime={new Date(entry.at).toISOString()} title={stamp(entry.at, now)}>
                {ago(now - entry.at, now)}
            </time>
            <span className="who">{entry.actor ?? entry.who}</span>
            <span className="what">
                {entry.result === 'retried' ? <Dot tone="warn" /> : null}
                <Dots
                    parts={[
                        ...(entry.actor === undefined ? [] : [['who', entry.who] as const]),
                        ['what', entry.what],
                        ...(typeof entry.rule === 'string' ? [['rule', entry.rule] as const] : []),
                        ...(entry.where === ''
                            ? []
                            : [['where', <Where known={known} name={entry.where} />] as const]),
                    ]}
                />
                {entry.output === undefined ? null : (
                    <details>
                        <summary>Manager output</summary>
                        <pre>{entry.output}</pre>
                    </details>
                )}
            </span>
            <span className="du">
                {entry.took === undefined
                    ? entry.where === ''
                        ? ''
                        : dur(entry.duration)
                    : dur(entry.took)}
            </span>
        </div>
    );
}
