import { Section } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { JournalEntry, LibraryEntry } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { stamp } from '../../../../../application/fleet/said.ts';
import { useOverlays } from '../../overlays/overlaid.tsx';
import { Icon } from '../../parts/icons.tsx';
import { description } from '../../parts/recorded.tsx';
import { usePage } from '../../shell/context.tsx';
import { ordered } from '../library/shelved.ts';
import { identity } from '../library/title.ts';

function Starter({ entry }: { readonly entry: LibraryEntry }): ReactElement {
    const { open } = usePage();
    const overlays = useOverlays();
    const { icon, title, source, target } = identity(entry);
    const proof = servedOf(entry.proof);
    return (
        <article className="starter">
            <button
                className="job-link"
                onClick={() => {
                    open({ page: 'machinefile', id: entry.id });
                }}
                type="button"
            >
                <span className="htile">
                    <Icon name={icon} />
                </span>
                <b>{title}</b>
                <span className="t2">{entry.sentence}</span>
            </button>
            <div>
                <span className="t3">
                    {proof === 'preview'
                        ? 'Preview'
                        : proof === 'proven'
                          ? 'Proven'
                          : `From ${source}`}
                </span>
                <button
                    aria-label={`Spawn ${target}`}
                    className="btn sm"
                    onClick={(event) => {
                        overlays.spawn({ machinefile: entry.id }, event.currentTarget);
                    }}
                    type="button"
                >
                    <Icon name="plus" />
                    Spawn
                </button>
            </div>
        </article>
    );
}
export function Start({
    library,
}: {
    readonly library: readonly LibraryEntry[];
}): null | ReactElement {
    const jobs = ordered(library.filter((entry) => entry.kind === 'machinefile')).slice(0, 3);
    if (!jobs.length) {
        return null;
    }
    return (
        <Section bare title="Start with a Machinefile">
            <div className="starters">
                {jobs.map((entry) => (
                    <Starter entry={entry} key={entry.id} />
                ))}
            </div>
        </Section>
    );
}

export function Recent({
    entries,
    now,
}: {
    readonly entries: readonly JournalEntry[];
    readonly now: number;
}): ReactElement {
    const { open } = usePage();
    if (entries.length === 0) {
        return <></>;
    }
    const recent = entries.toSorted((a, b) => b.at - a.at).slice(0, 3);
    const go = () => {
        open({ page: 'journal', query: {} });
    };
    return (
        <Section
            action={
                <button className="btn sm" onClick={go} type="button">
                    Journal
                </button>
            }
            bare
            title="Recent actions"
        >
            <div className="recent-actions">
                {recent.map((entry, i) => (
                    <div key={i}>
                        <time dateTime={new Date(entry.at).toISOString()}>
                            {stamp(entry.at, now)}
                        </time>
                        <span>{entry.call === undefined ? entry.what : description(entry)}</span>
                    </div>
                ))}
            </div>
        </Section>
    );
}
