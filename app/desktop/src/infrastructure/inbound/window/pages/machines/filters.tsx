import { Button } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { Query } from '../../../../../application/routes/route.ts';
import { Icon } from '../../parts/icons.tsx';
import { AS_TYPED } from '../../parts/typed.ts';
import { focusHeading } from '../../shell/holding.ts';

export type Option = readonly [value: string, label: string];

const STATES: readonly Option[] = [
    ['running', 'Running'],
    ['stopped', 'Stopped'],
    ['silent', 'Not answering'],
    ['away', 'Away'],
];

const CHECKS: readonly Option[] = [
    ['fail', 'Failing'],
    ['unread', "Can't check"],
    ['pass', 'All pass'],
];

function Choice({
    label,
    options,
    pick,
    value,
}: {
    readonly label: string;
    readonly options: readonly Option[];
    readonly pick: (value: string) => void;
    readonly value: string | undefined;
}): ReactElement {
    return (
        <select
            aria-label={label}
            className={value === undefined ? 'fsel' : 'fsel on'}
            onChange={(event) => {
                pick(event.target.value);
            }}
            value={value ?? ''}
        >
            <option value="">{label}</option>
            {options.map(([key, said]) => (
                <option key={key} value={key}>{`${label}: ${said}`}</option>
            ))}
        </select>
    );
}

// value: what a part of the bar reads and writes: the address's filters, and a change of one ('' for all of them).
type Setting = {
    readonly query: Query;
    readonly set: (key: string, value: string | undefined) => void;
};

function Search({ query, set }: Setting): ReactElement {
    return (
        <label className="fsearch">
            <Icon name="search" />
            <input
                aria-label="Search machines"
                {...AS_TYPED}
                onChange={(event) => {
                    set('q', event.target.value);
                }}
                placeholder="Search machines"
                value={query.q ?? ''}
            />
        </label>
    );
}

function Chip({
    check,
    set,
}: {
    readonly check: string;
    readonly set: Setting['set'];
}): ReactElement {
    return (
        <button
            className="chip solid"
            onClick={() => {
                set('check', undefined);
            }}
            type="button"
        >
            {check} fails <Icon name="x" />
            <span className="vh-only">Remove this filter</span>
        </button>
    );
}

// value: the filter bar of Machines: search, State, Checks, Device, the check chip from Health, and Clear; every
// value: change is written to the address, which the page reads back.
export function Filters({
    check,
    devices,
    filtered,
    query,
    set,
}: Setting & {
    readonly check: string | undefined;
    readonly devices: readonly Option[];
    readonly filtered: boolean;
}): ReactElement {
    const choices: readonly (readonly [key: string, label: string, options: readonly Option[]])[] =
        [
            ['state', 'State', STATES],
            ['checks', 'Checks', CHECKS],
            ['host', 'Device', devices],
        ];
    return (
        <div className="fbar fleet">
            <Search query={query} set={set} />
            {choices.map(([key, label, options]) => (
                <Choice
                    key={key}
                    label={label}
                    options={options}
                    pick={(value) => {
                        set(key, value);
                    }}
                    value={query[key]}
                />
            ))}
            {check === undefined ? null : <Chip check={check} set={set} />}
            {filtered ? (
                <Button
                    press={() => {
                        set('', undefined);
                        focusHeading();
                    }}
                    small
                    weight="quiet"
                >
                    Clear
                </Button>
            ) : null}
        </div>
    );
}
