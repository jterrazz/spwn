import { Section } from '@spwn/components/graphite';
import { program } from '@spwn/core/extension/display';
import { useState } from 'react';
import type { CSSProperties, ReactElement, ReactNode } from 'react';

import type { LibraryEntry } from '../../../../../application/fleet/model.ts';
import type { Read } from '../../../../../application/fleet/read.ts';
import { EmptyState } from '../../parts/empty.tsx';
import { Bar, View } from './bar.tsx';
import { Card } from './card.tsx';
import { Files } from './files.tsx';
import type { Galleried, Shown } from './galleried.ts';
import { Head } from './head.tsx';
import { fitOf, followersOf, kindOf } from './placed.ts';
import type { Gallery as Laid, Shelf } from './shelved.ts';
import { filterOf, galleryOf, sectorOf, shelfOf } from './shelved.ts';
import { Stated } from './stated.tsx';

// value: how many columns a shelf spans, as the sheet's `--n` reads it.
const spanOf = (span: number): CSSProperties => Object.fromEntries([['--n', span]]);

function Carded({
    entry,
    every,
    job = false,
}: {
    readonly entry: LibraryEntry;
    readonly every: Galleried;
    readonly job?: boolean;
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
        />
    );
}

function Grid({
    entries,
    every,
}: {
    readonly entries: readonly LibraryEntry[];
    readonly every: Galleried;
}): ReactElement {
    return (
        <div className="pgrid">
            {entries.map((entry) => (
                <Carded entry={entry} every={every} key={entry.id} />
            ))}
        </div>
    );
}

// value: how many cards the All grid draws before the owner asks for the rest.
export const FIRST_CARDS = 24;

// invariant: a long All grid draws its first cards and one verb for the rest, so the page, and the tree a screen
// invariant: reader walks, hold a few dozen cards rather than the whole Library.
function Paged({
    entries,
    every,
}: {
    readonly entries: readonly LibraryEntry[];
    readonly every: Galleried;
}): ReactElement {
    const [whole, setWhole] = useState(false);
    const templates = entries.filter((entry) => entry.kind === 'template').slice(0, 4);
    const selected = new Set<LibraryEntry>();
    for (const entry of [...templates, ...entries]) {
        if (selected.size >= FIRST_CARDS) {
            break;
        }
        selected.add(entry);
    }
    const shown = whole ? entries : entries.filter((entry) => selected.has(entry));
    const rest = entries.length - shown.length;
    return (
        <>
            {Array.from(Map.groupBy(shown, shelfOf), ([title, files]) => (
                <div className="collection" key={title}>
                    <h3 className="shh">{title}</h3>
                    <Grid entries={files} every={every} />
                </div>
            ))}
            {rest > 0 ? (
                <button
                    className="disc"
                    onClick={() => {
                        setWhole(true);
                    }}
                    type="button"
                >
                    {`Show the other ${String(rest)}`}
                </button>
            ) : null}
        </>
    );
}

function ShelfOf({ every, one }: { readonly every: Galleried; readonly one: Shelf }): ReactElement {
    const { sector } = one;
    return (
        <div className={sector === undefined ? 'shelf all' : 'shelf'} style={spanOf(one.span)}>
            <h3 className="shh">
                {sector === undefined ? (
                    'Proven'
                ) : (
                    <button
                        className="lnk"
                        onClick={() => {
                            every.filter({ ...every.query, sector, tag: '' });
                        }}
                        type="button"
                    >
                        {sector}
                    </button>
                )}
            </h3>
            {one.entries.map((entry) => (
                <Carded entry={entry} every={every} job key={entry.id} />
            ))}
        </div>
    );
}

function Yours({
    every,
    yours,
}: {
    readonly every: Galleried;
    readonly yours: readonly LibraryEntry[];
}): ReactNode {
    return yours.length > 0 ? (
        <Section bare title="Yours">
            <Grid entries={yours} every={every} />
        </Section>
    ) : null;
}

function Empty({ every }: { readonly every: Galleried }): ReactElement {
    return (
        <EmptyState
            command={`${program} library list`}
            docs={every.docs}
            sentence="Nothing in the Library matches."
            verb={
                <button
                    className="btn sm"
                    onClick={() => {
                        every.filter({});
                    }}
                    type="button"
                >
                    Clear the filters
                </button>
            }
        />
    );
}

function Body({
    every,
    laid,
    toggle,
}: {
    readonly every: Galleried;
    readonly laid: Laid;
    readonly toggle: ReactElement;
}): ReactNode {
    switch (laid.kind) {
        case 'empty': {
            return <Empty every={every} />;
        }
        case 'all': {
            return (
                <Section action={toggle} bare title={`All · ${String(laid.entries.length)}`}>
                    <Paged entries={laid.entries} every={every} />
                </Section>
            );
        }
        case 'filtered': {
            return (
                <>
                    {laid.jobs.length > 0 ? (
                        <Section action={toggle} bare title={laid.title}>
                            <Grid entries={laid.jobs} every={every} />
                        </Section>
                    ) : null}
                    <Yours every={every} yours={laid.yours} />
                </>
            );
        }
        default: {
            return (
                <>
                    <Section action={toggle} bare title={`Jobs · ${String(laid.count)}`}>
                        <div className="shelves">
                            {laid.shelves.map((one) => (
                                <ShelfOf every={every} key={one.sector ?? 'proven'} one={one} />
                            ))}
                        </div>
                    </Section>
                    <Yours every={every} yours={laid.yours} />
                </>
            );
        }
    }
}

// invariant: the sector chips show while a sector is served; files without sectors are grouped by kind and source.
function Shelved(every: Galleried): ReactElement {
    const [shown, show] = useState<Shown>('cards');
    const laid = galleryOf(every.entries, filterOf(every.query));
    const chips = every.entries.some((entry) => sectorOf(entry) !== undefined);
    const toggle = <View show={show} shown={shown} />;
    return (
        <>
            <Bar chips={chips} filter={every.filter} query={every.query} />
            {shown === 'files' ? (
                <Files every={every} shown={toggle} />
            ) : (
                <Body every={every} laid={laid} toggle={toggle} />
            )}
        </>
    );
}

export function Gallery({
    library,
    now,
    ...given
}: Omit<Galleried, 'entries'> & {
    readonly library: Read<readonly LibraryEntry[]>;
    readonly now: number;
}): ReactElement {
    return (
        <>
            <Head open={given.open} tab="gallery" />
            <Stated label="Reading the Library" now={now} read={library}>
                {(entries) => <Shelved {...given} entries={entries} />}
            </Stated>
        </>
    );
}
