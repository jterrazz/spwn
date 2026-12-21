import { Section } from '@spwn/components/graphite';
import type { ReactElement, ReactNode } from 'react';

import type { LibraryEntry } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Galleried } from './galleried.ts';
import { followersOf } from './placed.ts';
import { filterOf, matching, ordered, sectorOf } from './shelved.ts';

// value: who a Machinefile is for: its name, or its sentence where the source names it by its file alone.
export function forOf(entry: LibraryEntry): string {
    return entry.name === entry.id || entry.name === servedOf(entry.file)
        ? entry.sentence
        : entry.name;
}

export function Files({
    every,
    shown,
}: {
    readonly every: Galleried;
    readonly shown: ReactNode;
}): ReactElement {
    const catalog = every.entries.every((entry) => servedOf(entry.shipped) === undefined);
    const files = every.entries.filter(matching(filterOf(every.query)));
    const listed = catalog ? ordered(files) : files;
    return (
        <Section action={shown} title={catalog ? 'All files' : 'Every Machinefile'}>
            <div className="tscroll" data-rows="">
                <table className="tbl">
                    <thead>
                        <tr>
                            <th>File</th>
                            {catalog ? (
                                <>
                                    <th>Kind</th>
                                    <th>Source</th>
                                </>
                            ) : (
                                <>
                                    <th>For</th>
                                    <th>Sector</th>
                                    <th className="n1 r">Machines</th>
                                </>
                            )}
                        </tr>
                    </thead>
                    <tbody>
                        {listed.map((entry) => {
                            const followed = followersOf(entry.id, every.devices).length;
                            const opened = (): void => {
                                every.open({ id: entry.id, page: 'machinefile' });
                            };
                            return (
                                <tr className="go" key={entry.id} onClick={opened}>
                                    <td>
                                        <button
                                            className="nbtn mono"
                                            onClick={opened}
                                            type="button"
                                        >
                                            <span className="nm">
                                                {catalog
                                                    ? entry.name
                                                    : (servedOf(entry.file) ?? entry.id)}
                                            </span>
                                        </button>
                                    </td>
                                    {catalog ? (
                                        <>
                                            <td className="t2">{entry.kind}</td>
                                            <td className="t3">{entry.source}</td>
                                        </>
                                    ) : (
                                        <>
                                            <td className="t2">{forOf(entry)}</td>
                                            <td className="t3">{sectorOf(entry) ?? '—'}</td>
                                            <td className="num">
                                                {followed > 0 ? (
                                                    followed
                                                ) : (
                                                    <span className="nil t3">—</span>
                                                )}
                                            </td>
                                        </>
                                    )}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </Section>
    );
}
