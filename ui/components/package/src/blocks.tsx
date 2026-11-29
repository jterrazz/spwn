import type { ReactElement, ReactNode } from 'react';

/** What a mark or a notice means, as a colour: none for `plain`. */
export type Tone = 'bad' | 'new' | 'ok' | 'plain' | 'warn';

/** One thing said above the rest of a page, under its tone. */
export function Notice({
    detail,
    title,
    tone,
}: {
    readonly detail: string;
    readonly title: string;
    readonly tone: Tone;
}): ReactElement {
    return (
        <div className="ui-notice" data-tone={tone}>
            <span className="ui-pip" />
            <div>
                <b>{title}</b>
                <span>{detail}</span>
            </div>
        </div>
    );
}

/** A few words under a tone, as a pill. */
export function Badge({
    text,
    tone,
}: {
    readonly text: string;
    readonly tone: Tone;
}): ReactElement {
    return (
        <span className="ui-badge" data-tone={tone}>
            {text}
        </span>
    );
}

/** A thing by its name, behind the mark it is known by. */
export function Named({
    label,
    mark,
}: {
    readonly label: string;
    readonly mark: ReactNode;
}): ReactElement {
    return (
        <span className="ui-named">
            {mark}
            {label}
        </span>
    );
}

/** A row of short readings, four to a line: what each is about, the words that matter, and the rest. */
export function Tiles({
    tiles,
}: {
    readonly tiles: readonly {
        readonly label: string;
        readonly note: string;
        readonly value: string;
    }[];
}): ReactElement {
    return (
        <div className="ui-tiles">
            {tiles.map((tile) => (
                <div className="ui-card" key={tile.label}>
                    <span className="ui-quiet">{tile.label}</span>
                    <span className="ui-value">{tile.value}</span>
                    {tile.note === '' ? undefined : <span className="ui-quiet">{tile.note}</span>}
                </div>
            ))}
        </div>
    );
}

/**
 * A table under its title: one head per column, one row per key, and the sentence `none` in place of the rows when
 * there is none, so an empty table is never a blank card.
 */
export function Table({
    columns,
    none,
    rows,
    title,
}: {
    readonly columns: readonly string[];
    readonly none: string;
    readonly rows: readonly { readonly cells: readonly ReactNode[]; readonly key: string }[];
    readonly title: string;
}): ReactElement {
    return (
        <section className="ui-section">
            <h4>{title}</h4>
            <div className="ui-card ui-flush">
                {rows.length === 0 ? (
                    <p className="ui-none">{none}</p>
                ) : (
                    <table className="ui-table">
                        <thead>
                            <tr>
                                {columns.map((column, at) => (
                                    <th key={`${at}:${column}`} scope="col">
                                        {column}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row) => (
                                <tr key={row.key}>
                                    {row.cells.map((cell, at) => (
                                        <td key={`${at}:${columns[at] ?? ''}`}>{cell}</td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </section>
    );
}
