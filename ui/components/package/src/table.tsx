import type { ReactElement, ReactNode } from 'react';

type Column = { readonly end: boolean; readonly label: string };

type Row = {
    readonly cells: readonly ReactNode[];
    readonly key: string;
    readonly press?: () => void;
};

function Line({
    columns,
    row,
}: {
    readonly columns: readonly Column[];
    readonly row: Row;
}): ReactElement {
    return (
        <tr
            className={row.press === undefined ? undefined : 'ui-go'}
            onClick={row.press}
            onKeyDown={(event) => {
                if (event.key === 'Enter' && event.target === event.currentTarget) {
                    row.press?.();
                }
            }}
            tabIndex={row.press === undefined ? undefined : 0}
        >
            {row.cells.map((cell, at) => (
                <td
                    className={columns[at]?.end === true ? 'ui-end' : undefined}
                    key={`${at}:${columns[at]?.label ?? ''}`}
                >
                    {cell}
                </td>
            ))}
        </tr>
    );
}

/**
 * A table under its title: one head per column, at the end of its place when the column holds figures; one row per
 * key, which a press opens when it has somewhere to go; and the sentence `none` in place of the rows when there is
 * none, so an empty table is never a blank card. No cell wraps: what is longer than its place is cut short.
 */
export function Table({
    columns,
    none,
    rows,
    title,
}: {
    readonly columns: readonly Column[];
    readonly none: string;
    readonly rows: readonly Row[];
    readonly title: string;
}): ReactElement {
    return (
        <section className="ui-section">
            {title === '' ? undefined : (
                <div className="ui-title">
                    <h4>{title}</h4>
                </div>
            )}
            <div className="ui-card ui-flush">
                {rows.length === 0 ? (
                    <p className="ui-none">{none}</p>
                ) : (
                    <table aria-label={title} className="ui-table">
                        <thead>
                            <tr>
                                {columns.map((column, at) => (
                                    <th
                                        className={column.end ? 'ui-end' : undefined}
                                        key={`${at}:${column.label}`}
                                        scope="col"
                                    >
                                        {column.label}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row) => (
                                <Line columns={columns} key={row.key} row={row} />
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </section>
    );
}
