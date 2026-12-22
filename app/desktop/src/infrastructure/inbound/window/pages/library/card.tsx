import { Count, Tag } from '@spwn/components/graphite';
import type { KeyboardEvent, MouseEvent, ReactElement } from 'react';

import type { LibraryEntry } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { creationSource } from '../../../../../application/fleet/rules.ts';
import { plural } from '../../../../../application/fleet/said.ts';
import { Icon } from '../../parts/icons.tsx';
import { Requirements } from './contents.tsx';
import { systemName } from './declared.ts';
import type { Fit } from './placed.ts';
import { freeTags, jobName } from './shelved.ts';
import { Sign } from './sign.tsx';
import { identity, shortName } from './title.ts';

export type Carded = {
    readonly entry: LibraryEntry;
    readonly fit: Fit;
    readonly followers: number;
    readonly job?: boolean;
    // value: its shelf says once that everything on it is a preview.
    readonly told?: boolean;
    readonly open: () => void;
    readonly spawn: () => void;
    readonly single: boolean;
    readonly tagged: (tag: string) => void;
};

const held = (event: MouseEvent): void => {
    event.stopPropagation();
};

const titleOf = shortName;
function labelOf(entry: LibraryEntry, preview: boolean): string {
    const system = servedOf(entry.system);
    const name = servedOf(entry.shipped) === undefined ? identity(entry).title : titleOf(entry);
    return `${name}${system === undefined ? '' : `, ${systemName(system)}`}${preview ? ', preview' : ''}`;
}

export function Tile({ entry }: { readonly entry: LibraryEntry }): ReactElement {
    return (
        <span className="htile">
            <Sign entry={entry} />
        </span>
    );
}

function Marks({
    entry,
    followers,
    told,
}: {
    readonly entry: LibraryEntry;
    readonly followers: number;
    readonly told: boolean;
}): ReactElement {
    const licence = servedOf(entry.licence);
    return (
        <div className="ah">
            <Tile entry={entry} />
            <span className="sp" />
            {servedOf(entry.proof) === 'preview' && !told ? (
                <span
                    className="chip pv"
                    title={`Not proven by a real spawn yet${licence === undefined ? '' : `: needs ${licence.toLowerCase()}`}`}
                >
                    Preview
                </span>
            ) : null}
            {followers > 0 ? (
                <Count
                    label={`${plural(followers, 'machine')} follow${followers > 1 ? '' : 's'} it`}
                    n={followers}
                />
            ) : null}
        </div>
    );
}

function Foot({
    entry,
    fit,
    single,
    spawn,
}: Pick<Carded, 'entry' | 'fit' | 'single' | 'spawn'>): ReactElement {
    return (
        <div className="pf">
            {fit.kind === 'needs' ? <span className="no">{fit.said}</span> : null}
            <span className="sp" />
            {fit.kind === 'device' ? null : (
                <button
                    aria-description={single ? identity(entry).target : undefined}
                    aria-label={single ? undefined : `Spawn ${identity(entry).target}`}
                    className="btn sm"
                    onClick={(event) => {
                        event.stopPropagation();
                        spawn();
                    }}
                    type="button"
                >
                    <Icon name="plus" />
                    Spawn
                </button>
            )}
        </div>
    );
}

// invariant: a card is the link to its Machinefile, read by Enter as by a click; its tags and its Spawn act alone, and
// it says where it fits only when it does not (F1 A).
export function Card({
    entry,
    fit,
    followers,
    job = false,
    open,
    single,
    spawn,
    tagged,
    told = false,
}: Carded): ReactElement {
    const tags = freeTags(entry);
    const plain = servedOf(entry.shipped) === undefined;
    const keyed = (event: KeyboardEvent<HTMLDivElement>): void => {
        if (event.key === 'Enter' && event.target === event.currentTarget) {
            event.preventDefault();
            open();
        }
    };
    return (
        <div
            aria-label={labelOf(entry, servedOf(entry.proof) === 'preview')}
            className="pcard"
            onClick={open}
            onKeyDown={keyed}
            role="link"
            tabIndex={0}
        >
            <Marks entry={entry} followers={followers} told={told} />
            {plain ? (
                <div className="job-title">{identity(entry).title}</div>
            ) : (
                <div className="pn">{job ? jobName(titleOf(entry)) : titleOf(entry)}</div>
            )}
            <div className="pd">{entry.sentence}</div>
            {plain ? <Requirements entry={entry} /> : null}
            {plain && servedOf(entry.proof) === 'proven' ? (
                <span className="job-info">Proven</span>
            ) : null}
            {tags.length > 0 ? (
                <span className="tags" onClick={held}>
                    {tags.map((tag) => (
                        <Tag
                            key={tag}
                            name={tag}
                            press={() => {
                                tagged(tag);
                            }}
                        />
                    ))}
                </span>
            ) : null}
            {creationSource(entry) ? (
                <Foot entry={entry} fit={fit} single={single} spawn={spawn} />
            ) : null}
        </div>
    );
}
