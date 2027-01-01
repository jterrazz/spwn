import type { ReactElement } from 'react';

import type { LibraryEntry } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { Card } from './card.tsx';
import type { Galleried } from './galleried.ts';
import { fitOf, followersOf, kindOf } from './placed.ts';

export function Carded({
    entry,
    every,
    job = false,
    told,
}: {
    readonly entry: LibraryEntry;
    readonly every: Galleried;
    readonly job?: boolean;
    readonly told: boolean;
}): ReactElement {
    return (
        <Card
            entry={entry}
            fit={fitOf(entry, every.devices, every.operations, kindOf(entry.id, every.devices))}
            followers={followersOf(entry.id, every.devices).length}
            job={job}
            open={() => {
                every.open({ id: entry.id, page: 'machinefile' });
            }}
            single={every.entries.length === 1}
            spawn={() => {
                every.spawn(entry);
            }}
            tagged={(tag) => {
                every.filter({ ...every.query, sector: '', tag });
            }}
            told={told}
        />
    );
}

// value: whether a shelf holds previews alone, which is then said once above it rather than on every card.
const previews = (entries: readonly LibraryEntry[]): boolean =>
    entries.length > 1 && entries.every((one) => servedOf(one.proof) === 'preview');

const Untried = (): ReactElement => <span className="chip pv">Preview · no verified run yet</span>;

export function Grid({
    entries,
    every,
    title,
}: {
    readonly entries: readonly LibraryEntry[];
    readonly every: Galleried;
    readonly title?: string;
}): ReactElement {
    const told = previews(entries);
    return (
        <>
            {title === undefined && !told ? null : (
                <div className="shelved">
                    {title === undefined ? null : <h3 className="shh">{title}</h3>}
                    {told ? <Untried /> : null}
                </div>
            )}
            <div className="pgrid">
                {entries.map((entry) => (
                    <Carded entry={entry} every={every} key={entry.id} told={told} />
                ))}
            </div>
        </>
    );
}
