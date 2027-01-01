import { Button } from '@spwn/components/graphite';
import { memo } from 'react';
import type { KeyboardEvent, ReactElement, ReactNode } from 'react';

import { makerSaid, nested, stepsOf } from '../../../../../application/fleet/family.ts';
import { alike } from '../../../../../application/fleet/same.ts';
import { Icon } from '../../parts/icons.tsx';
import { OperationLine } from '../../parts/operation.tsx';
import { Mark } from '../../ui/marks.tsx';
import { ChecksCell, LoadCell, LoadHeads, PhoneCell, StateCell } from './cells.tsx';
import type { Row, Verb } from './rows.ts';

// value: what a checkbox reads and does: the machines of a device, the machines selected, and a press on a row's box.
export type Selecting = {
    readonly kids: (row: Row) => readonly string[];
    readonly selected: ReadonlySet<string>;
    readonly toggle: (row: Row) => void;
};

// value: how one table of machines is drawn: whether its rows carry a checkbox, whether machines are indented under
// value: their device, and whether its heads are said for a screen reader alone (every card but the first).
export type Drawn = {
    readonly alone?: boolean;
    readonly kids: boolean;
    readonly quiet: boolean;
    readonly select?: Selecting;
};

export type Acts = {
    readonly act: (verb: Verb) => void;
    readonly open: (row: Row) => void;
};

// invariant: ↑ and ↓ move between the names of one table, and Enter on a name opens its machine.
function between(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
        return;
    }
    const names = [
        ...event.currentTarget.querySelectorAll<HTMLButtonElement>('button.nbtn'),
    ].filter((name) => name.offsetParent !== null);
    const at = event.target instanceof HTMLButtonElement ? names.indexOf(event.target) : -1;
    const next = at < 0 ? undefined : names[at + (event.key === 'ArrowDown' ? 1 : -1)];
    if (next !== undefined) {
        event.preventDefault();
        next.focus();
    }
}

// value: the checkbox of one row, as that row alone needs it.
type Checking = {
    readonly checked: boolean;
    readonly closed: boolean;
    readonly toggle: (row: Row) => void;
};

function checkingOf(row: Row, { kids: under, selected, toggle }: Selecting): Checking {
    const kids = row.head ? under(row) : [row.id];
    const checked = kids.length > 0 && kids.every((id) => selected.has(id));
    return { checked, closed: kids.length === 0, toggle };
}

function Check({ check, row }: { readonly check: Checking; readonly row: Row }): ReactElement {
    return (
        <td className="chk">
            <input
                aria-label={`Select ${row.head ? `${row.name} and its machines` : row.name}`}
                checked={check.checked}
                className="cbx"
                disabled={check.closed}
                onChange={() => {
                    check.toggle(row);
                }}
                onClick={(event) => {
                    event.stopPropagation();
                }}
                type="checkbox"
            />
        </td>
    );
}

// value: how far a machine stands in under the one that made it.
function insetOf(depth: number) {
    const inset = 8 + 14 * stepsOf(depth);
    return { marginLeft: inset, maxWidth: `calc(100% - ${String(inset)}px)` };
}

function NameCell({
    depth,
    open,
    row,
}: {
    readonly depth: number;
    readonly open: () => void;
    readonly row: Row;
}): ReactElement {
    const maker = makerSaid(row.maker, depth);
    const under = row.head ? '' : [maker, row.machinefile].filter(Boolean).join(' · ');
    return (
        <td className="name">
            <button
                aria-description={row.need}
                aria-label={row.name}
                className="nbtn"
                onClick={(event) => {
                    event.stopPropagation();
                    open();
                }}
                style={depth === 0 ? undefined : insetOf(depth)}
                title={[row.name, maker, row.kindName].filter(Boolean).join(' · ')}
                type="button"
            >
                <Mark name={row.head ? 'device' : 'guest'} />
                <span className="nm">{row.name}</span>
                {under === '' ? null : <small className="sp-file-ref">{under}</small>}
            </button>
            {row.spawn === undefined ? null : (
                <OperationLine
                    at={row.spawn.at}
                    done="Spawned"
                    label={row.spawn.label}
                    running={row.spawn.running}
                    size="name"
                    steps={row.spawn.steps}
                />
            )}
        </td>
    );
}

// value: the row's verb, shown over its load on hover or focus, closed while an operation runs on it.
function VerbCell({
    acts,
    alone,
    row,
}: {
    readonly acts: Acts;
    readonly alone: boolean;
    readonly row: Row;
}): ReactElement {
    const { verb } = row;
    return (
        <td className="ldc vcl">
            <LoadCell alone={alone} load={row.load} />
            <span
                className="vc"
                onClick={(event) => {
                    event.stopPropagation();
                }}
            >
                {verb === undefined ? null : (
                    <Button
                        disabled={verb.busy}
                        icon={<Icon name={verb.icon} />}
                        label={verb.label}
                        press={() => {
                            acts.act(verb);
                        }}
                        small
                    >
                        {verb.word}
                    </Button>
                )}
            </span>
        </td>
    );
}

function RowOf({
    acts,
    alone,
    check,
    depth,
    kid,
    phone,
    row,
}: {
    readonly acts: Acts;
    readonly alone: boolean;
    readonly check: Checking | undefined;
    readonly depth: number;
    readonly kid: boolean;
    readonly phone: boolean;
    readonly row: Row;
}): ReactElement {
    const className = ['go', kid ? 'kid' : '', row.head ? 'hostrow' : ''].filter(Boolean).join(' ');
    const open = (): void => {
        acts.open(row);
    };
    return (
        <tr className={className} onClick={open}>
            {check === undefined ? null : <Check check={check} row={row} />}
            <NameCell depth={depth} open={open} row={row} />
            <td className="stc">
                <StateCell row={row} />
            </td>
            <td className="hc">
                <ChecksCell row={row} />
            </td>
            <VerbCell acts={acts} alone={alone} row={row} />
            <PhoneCell load={row.load} shown={phone} />
        </tr>
    );
}

// invariant: a row is drawn again only when what it says changed, whatever became of the rows beside it.
const FleetRow = memo(RowOf, alike);

function Head({ drawn, word }: { readonly drawn: Drawn; readonly word: string }): ReactNode {
    return drawn.quiet ? <span className="vh-only">{word}</span> : word;
}

export function FleetTable({
    acts,
    drawn,
    rows,
}: {
    readonly acts: Acts;
    readonly drawn: Drawn;
    readonly rows: readonly Row[];
}): ReactElement {
    const placed = [
        ...rows.filter((row) => row.head).map((item) => ({ above: [], item })),
        ...nested(rows.filter((row) => !row.head)),
    ];
    const made = placed.some(({ item }) => item.maker !== undefined);
    return (
        <div className="tscroll" data-rows="" onKeyDown={between}>
            <table className={made ? 'tbl fleet made' : 'tbl fleet'}>
                <thead>
                    <tr>
                        {drawn.select === undefined ? null : (
                            <th className="chk">
                                <span className="vh-only">Select</span>
                            </th>
                        )}
                        <th>
                            <Head drawn={drawn} word="Machine" />
                        </th>
                        <th>
                            <Head drawn={drawn} word="State" />
                        </th>
                        <th>
                            <Head drawn={drawn} word="Checks" />
                        </th>
                        <th className="ldh">
                            {drawn.quiet ? <Head drawn={drawn} word="Load" /> : <LoadHeads />}
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {placed.map(({ above, item: row }, at) => (
                        <FleetRow
                            acts={acts}
                            alone={drawn.alone === true}
                            check={drawn.select && checkingOf(row, drawn.select)}
                            depth={above.length}
                            key={row.id}
                            kid={drawn.kids && !row.head}
                            phone={!drawn.quiet && at === 0}
                            row={row}
                        />
                    ))}
                </tbody>
            </table>
        </div>
    );
}
