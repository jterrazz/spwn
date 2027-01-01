import type { ReactElement } from 'react';

import type { Query } from '../../../../../application/routes/route.ts';
import { Icon } from '../../parts/icons.tsx';
import { AS_TYPED } from '../../parts/typed.ts';
import type { Shown } from './galleried.ts';
import { filterOf, SECTORS } from './shelved.ts';

export function Bar({
    chips,
    filter,
    query,
}: {
    readonly chips: boolean;
    readonly filter: (query: Query) => void;
    readonly query: Query;
}): ReactElement {
    const { q, sector, tag } = filterOf(query);
    const chip = (on: boolean, label: string, to: string): ReactElement => (
        <button
            aria-pressed={on}
            className={`chip fchip${on ? ' solid' : ''}`}
            key={label}
            onClick={() => {
                filter({ ...query, sector: to, tag: '' });
            }}
            type="button"
        >
            {label}
        </button>
    );
    return (
        <div className="fbar lib">
            <label className="fsearch">
                <Icon name="search" />
                <input
                    aria-label="Search Machinefiles"
                    {...AS_TYPED}
                    onChange={(event) => {
                        filter({ ...query, q: event.target.value });
                    }}
                    placeholder="Search Machinefiles"
                    value={q}
                />
            </label>
            {chips ? (
                <div aria-label="Sectors" className="chiprow" role="group">
                    {chip(sector === '', 'All', '')}
                    {SECTORS.map((one) => chip(sector === one, one, sector === one ? '' : one))}
                </div>
            ) : null}
            {tag === '' ? null : (
                <button
                    className="chip solid"
                    onClick={() => {
                        filter({ ...query, tag: '' });
                    }}
                    type="button"
                >
                    {tag} <Icon name="x" />
                    <span className="vh-only">Remove this filter</span>
                </button>
            )}
        </div>
    );
}

export function View({
    shown,
    show,
}: {
    readonly show: (shown: Shown) => void;
    readonly shown: Shown;
}): ReactElement {
    return (
        <div aria-label="Show as" className="seg" role="group">
            {(
                [
                    ['cards', 'Cards'],
                    ['files', 'Files'],
                ] as const
            ).map(([key, label]) => (
                <button
                    aria-pressed={shown === key}
                    key={key}
                    onClick={() => {
                        show(key);
                    }}
                    type="button"
                >
                    {label}
                </button>
            ))}
        </div>
    );
}
