import { Dot, PageHead, Section } from '@spwn/components/graphite';
import type { CSSProperties, ReactElement } from 'react';

import { healthOf } from '../../../../../application/fleet/rules.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { useNow } from '../../parts/aged.ts';
import { Cut } from '../../parts/dated.tsx';
import { Dots } from '../../parts/dots.tsx';
import { Icon } from '../../parts/icons.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import { matrixOf } from './matrix.ts';
import type { Column, Mark, Matrix, MatrixRow } from './matrix.ts';
import { checkedAgo, lastCheck, served, valueOf } from './post.ts';
import { Unchecked } from './untracked.tsx';

// invariant: a result is dated by the checks of its own computer, never by those of another.
const datedBy = ({ at }: Column, now: number): string =>
    at === undefined ? '' : ` · checked ${checkedAgo(at, now)}`;

function CellOf({
    cell,
    column,
    now,
    open,
    row,
}: {
    readonly cell: Mark;
    readonly column: Column;
    readonly now: number;
    readonly open: (route: Route) => void;
    readonly row: MatrixRow;
}): ReactElement {
    if (cell === 'fail') {
        const said = `${row.name} fails on ${column.name}`;
        return (
            <td>
                <button
                    aria-label={said}
                    className="mx"
                    onClick={() => {
                        open({ machine: column.id, page: 'machine', tab: 'machinefile' });
                    }}
                    title={`${said}${datedBy(column, now)}`}
                    type="button"
                >
                    <Dot tone="warn" />
                </button>
            </td>
        );
    }
    if (cell === 'empty') {
        return <td />;
    }
    const unread = cell === 'unread';
    const said = unread
        ? `${row.name}: can't check ${column.name}`
        : `${row.name} passes on ${column.name}`;
    return (
        <td>
            <span className="mx" title={`${said}${datedBy(column, now)}`}>
                <Dot tone={unread ? 'off' : 'ok'} />
            </span>
        </td>
    );
}

function CheckName({
    open,
    row,
}: {
    readonly open: (route: Route) => void;
    readonly row: MatrixRow;
}): ReactElement {
    if (!row.failing) {
        return (
            <span className="nbtn" title={row.declared}>
                <Dot tone={row.unread ? 'off' : 'ok'} />
                <span className="nm">{row.name}</span>
            </span>
        );
    }
    return (
        <button
            className="nbtn"
            onClick={() => {
                open({ page: 'machines', query: { check: row.key } });
            }}
            title={row.declared}
            type="button"
        >
            <Dot tone="warn" />
            <span className="nm">{row.name}</span>
        </button>
    );
}

// value: how many columns the name of a group stands over, as its sheet reads it.
const spanOf = (span: number): CSSProperties => Object.fromEntries([['--span', span]]);

function Heads({
    matrix,
    now,
    open,
}: {
    readonly matrix: Matrix;
    readonly now: number;
    readonly open: (route: Route) => void;
}): ReactElement {
    return (
        <thead>
            <tr>
                <th rowSpan={2}>Check</th>
                {matrix.groups.map((group) => (
                    <th
                        className="gh"
                        colSpan={group.columns.length}
                        key={group.name}
                        style={spanOf(group.columns.length)}
                    >
                        {group.name}
                    </th>
                ))}
            </tr>
            <tr>
                {matrix.groups
                    .flatMap((group) => group.columns)
                    .map((column) => (
                        <th
                            className="kh"
                            key={column.id}
                            title={`${column.name} · ${column.kind}${datedBy(column, now)}`}
                        >
                            <button
                                aria-label={column.name}
                                className="kb"
                                onClick={() => {
                                    open({ machine: column.id, page: 'machine', tab: 'overview' });
                                }}
                                tabIndex={-1}
                                type="button"
                            >
                                <Icon name={column.icon} />
                            </button>
                        </th>
                    ))}
            </tr>
        </thead>
    );
}

function Table({
    matrix,
    now,
    open,
}: {
    readonly matrix: Matrix;
    readonly now: number;
    readonly open: (route: Route) => void;
}): ReactElement {
    const columns = matrix.groups.flatMap((group) => group.columns);
    return (
        <div className="tscroll">
            <table className="tbl stack mtx">
                <Heads matrix={matrix} now={now} open={open} />
                <tbody>
                    {matrix.rows.map((row) => (
                        <tr key={row.key}>
                            <td className="cn lead">
                                <CheckName open={open} row={row} />
                            </td>
                            {columns.map((column, at) => (
                                <CellOf
                                    cell={row.cells[at] ?? 'empty'}
                                    column={column}
                                    key={column.id}
                                    now={now}
                                    open={open}
                                    row={row}
                                />
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

const LEGEND = (
    <>
        <Dot tone="ok" /> passes · <Dot tone="warn" /> fails · <Dot tone="off" /> can't check ·
        empty: not declared
    </>
);

// invariant: Health says the fleet's checks by the counting rule the Checks tile shares; while no source serves them
// it says so in words, never the fixture's figures.
export function Health(): ReactElement {
    const { fleet, open } = usePage();
    const now = useNow();
    const health = served(useRead(fleet.health));
    const devices = valueOf(useRead(fleet.devices)) ?? [];
    const library = valueOf(useRead(fleet.library)) ?? [];
    if (health === undefined) {
        return (
            <>
                <PageHead sub={<Cut />} title="Health" />
                <Section title="By check">
                    <div className="row">
                        <span className="t3">
                            The checks are not read yet, so there is nothing to count.
                        </span>
                    </div>
                </Section>
            </>
        );
    }
    if (health.every((row) => row.checks.length === 0)) {
        return (
            <>
                <PageHead sub={<Cut />} title="Health" />
                <Unchecked health={health} />
            </>
        );
    }
    const summed = healthOf(health);
    return (
        <>
            <PageHead
                sub={
                    <Cut>
                        <Dots
                            parts={[
                                ['fails', summed.line],
                                ['checked', `checked ${checkedAgo(lastCheck(health), now)}`],
                            ]}
                        />
                    </Cut>
                }
                title="Health"
            />
            <Section description={LEGEND} title="By check">
                <Table matrix={matrixOf(devices, health, library)} now={now} open={open} />
            </Section>
        </>
    );
}
