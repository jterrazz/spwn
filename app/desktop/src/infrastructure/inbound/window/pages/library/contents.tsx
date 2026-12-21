import { Section } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { LibraryEntry } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { Icon } from '../../parts/icons.tsx';
import { systemName } from './declared.ts';
import type { Opened } from './opened.ts';
import { followersOf } from './placed.ts';
import { headingOf, identity } from './title.ts';

export function Requirements({ entry }: { readonly entry: LibraryEntry }): ReactElement {
    const accounts = servedOf(entry.accounts);
    const system = servedOf(entry.system);
    return (
        <>
            {system ? (
                <span className="job-info">
                    <Icon name="host" />
                    {systemName(system)}
                </span>
            ) : null}
            {accounts !== undefined && accounts.length > 0 ? (
                <span className="job-info">
                    <Icon name="key" />
                    Connect {accounts.map(([, name]) => name).join(', ')}
                </span>
            ) : null}
        </>
    );
}

function Facts({ entry, open }: Opened): ReactElement {
    const proof = servedOf(entry.proof);
    const tags = servedOf(entry.tags) ?? [];
    return (
        <section className="entry-facts">
            <div className="entry-mark">
                <Icon name={identity(entry).icon} />
            </div>
            {identity(entry).title === headingOf(entry) ? null : <h2>{identity(entry).title}</h2>}
            <p className="t2">{entry.sentence}</p>
            <Requirements entry={entry} />
            {tags.length ? (
                <div className="tags">
                    {tags.map((tag) => (
                        <button
                            className="chip pv"
                            key={tag}
                            onClick={() => {
                                open({ page: 'library', query: { tag } });
                            }}
                            type="button"
                        >
                            {tag}
                        </button>
                    ))}
                </div>
            ) : null}
            {proof === 'preview' ? (
                <p className="t2">Preview · No verified run yet.</p>
            ) : proof === 'proven' ? (
                <p>Proven · Verified on a machine.</p>
            ) : null}
        </section>
    );
}
function FileInfo({ entry, devices, open }: Opened): ReactElement {
    const followers = followersOf(entry.id, devices);
    return (
        <div>
            <Section pad title="File">
                <dl className="kv">
                    <dt>Kind</dt>
                    <dd>{entry.kind}</dd>
                    <dt>Source</dt>
                    <dd>{entry.source}</dd>
                    <dt>Name</dt>
                    <dd className="mono">{entry.name}</dd>
                </dl>
            </Section>
            {followers.length ? (
                <Section title="Machines that follow it">
                    {followers.map(({ device, machine }) => {
                        const place = machine ?? device;
                        return (
                            <button
                                className="row"
                                key={place.id}
                                onClick={() => {
                                    open({
                                        page: 'machine',
                                        machine: place.id,
                                        tab: 'machinefile',
                                    });
                                }}
                                type="button"
                            >
                                {place.name}
                            </button>
                        );
                    })}
                </Section>
            ) : null}
        </div>
    );
}
export function Contents({
    every,
    library,
}: {
    readonly every: Opened;
    readonly library: readonly LibraryEntry[];
}): ReactElement {
    const { entry, open } = every;

    const related = library
        .filter((one) => one.kind === entry.kind && one.id !== entry.id)
        .slice(0, 3);

    return (
        <>
            <div className="entry-details">
                <Facts {...every} />
                <FileInfo {...every} />
            </div>
            {related.length ? (
                <Section bare title="Explore more">
                    <div className="related">
                        {related.map((one) => (
                            <button
                                className="entry-link"
                                key={one.id}
                                onClick={() => {
                                    open({ id: one.id, page: 'machinefile' });
                                }}
                                type="button"
                            >
                                <Icon name={identity(one).icon} />
                                <span>
                                    <b>{identity(one).title}</b>
                                    <span className="t2">{one.sentence}</span>
                                </span>
                                <Icon name="chev" />
                            </button>
                        ))}
                    </div>
                </Section>
            ) : null}
        </>
    );
}
