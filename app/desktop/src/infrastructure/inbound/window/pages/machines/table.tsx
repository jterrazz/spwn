import { Button } from '@spwn/components/graphite';
import type { KeyboardEvent, ReactElement, ReactNode } from 'react';

import { Icon } from '../../parts/icons.tsx';
import { OperationLine } from '../../parts/operation.tsx';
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

function Check({ row, select }: { readonly row: Row; readonly select: Selecting }): ReactElement {
    const kids = select.kids(row);
    const checked = row.head
        ? kids.length > 0 && kids.every((id) => select.selected.has(id))
        : select.selected.has(row.id);
    return (
        <td className="chk">
            <input
                aria-label={`Select ${row.head ? `${row.name} and its machines` : row.id}`}
                checked={checked}
                className="cbx"
                disabled={row.head && kids.length === 0}
                onChange={() => {
                    select.toggle(row);
                }}
                onClick={(event) => {
                    event.stopPropagation();
                }}
                type="checkbox"
            />
        </td>
    );
}

function NameCell({ open, row }: { readonly open: () => void; readonly row: Row }): ReactElement {
    return (
        <td className="name">
            <button
                aria-description={row.need}
                className="nbtn"
                onClick={(event) => {
                    event.stopPropagation();
                    open();
                }}
                title={row.kindName}
                type="button"
            >
                <Icon name={row.kind} />
                <span className="nm">{row.name}</span>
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

function FleetRow({
    acts,
    drawn,
    first,
    row,
}: {
    readonly acts: Acts;
    readonly drawn: Drawn;
    readonly first: boolean;
    readonly row: Row;
}): ReactElement {
    const kid = drawn.kids && !row.head;
    const className = ['go', kid ? 'kid' : '', row.head ? 'hostrow' : ''].filter(Boolean).join(' ');
    const open = (): void => {
        acts.open(row);
    };
    return (
        <tr className={className} onClick={open}>
            {drawn.select === undefined ? null : <Check row={row} select={drawn.select} />}
            <NameCell open={open} row={row} />
            <td className="stc">
                <StateCell alone={drawn.alone === true} row={row} />
            </td>
            <td className="hc">
                <ChecksCell checks={row.checks} />
            </td>
            <VerbCell acts={acts} alone={drawn.alone === true} row={row} />
            <PhoneCell load={row.load} shown={!drawn.quiet && first} />
        </tr>
    );
}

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
    return (
        <div className="tscroll" data-rows="" onKeyDown={between}>
            <table className="tbl fleet">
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
                    {rows.map((row, at) => (
                        <FleetRow
                            acts={acts}
                            drawn={drawn}
                            first={at === 0}
                            key={row.id}
                            row={row}
                        />
                    ))}
                </tbody>
            </table>
        </div>
    );
}
